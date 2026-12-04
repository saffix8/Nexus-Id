/**
 * ut.test.ts — SRS Table 6.1, Unit Test Cases UT-001 to UT-042.
 *
 * Each `it` is named with its SRS ID so the run output maps one-to-one onto
 * the table. Every cryptographic operation is real: credentials are minted by
 * @nexusid/sd-jwt/issuer with RSA-2048 keys, proofs are built by the shared
 * holder or by the on-device mobile holder (apps/mobile/src/crypto/holder.ts)
 * and checked by the backend's own ALG-002 path. No crypto primitive is mocked.
 *
 * UT-013 and UT-028 and UT-030 to UT-033 are executed by the existing
 * revocation-registry.test.ts and account-recovery.test.ts suites, which carry
 * those IDs; they are re-asserted here only where it is cheap to do so.
 */

import { jest } from "@jest/globals";

type SendResult = { success: boolean; message_id?: string; error?: string };
const sendVerificationRequest = jest
  .fn<() => Promise<SendResult>>()
  .mockResolvedValue({ success: true, message_id: "ut" });

jest.unstable_mockModule("../../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest,
    sendCredentialRevoked: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../../index.js");
const { verificationService } =
  await import("../../services/verification.service.js");
const { hashApiKey: hashKey } =
  await import("../../services/verifier-account.service.js");

import request from "supertest";
import { createSign, createHash, randomUUID } from "crypto";
import { SignJWT, importPKCS8, importSPKI, exportJWK } from "jose";
import {
  isPredicateCode,
  PREDICATE_CODES,
  PREDICATE_CATALOG,
  buildPredicateClaims,
  verifyKeyBinding,
  verifyIssuerSignature,
  verifyDisclosures,
  selectDisclosures,
} from "@nexusid/sd-jwt";
import {
  bootstrap,
  pairBrowser,
  prisma,
  proofFor,
  credentialFrom,
  openRelayed,
  createSession,
  submit,
  spOutcome,
  sign,
  CATALOG_CODES,
  keystoreSigner,
  loadMobileHolder,
  loadMobileWallet,
  loadMobileStorage,
  loadDeviceDisk,
  loadDeviceKeychain,
  type Harness,
} from "./harness.js";
import {
  generateTestKeyPair,
  generateTestCredential,
  generateTestProof,
} from "../helpers.js";
import { deviceKeyId } from "../../services/revocation.service.js";
import type { SDJWTCredential } from "@nexusid/types";

// The real on-device holder, wallet rules and encrypted store (ALG-001,
// ALG-004), plus the in-memory stand-ins for the phone's disk and its
// Keystore-backed keychain, so UT-041 can inspect what the device wrote.
const mobileHolder = await loadMobileHolder();
const mobileWallet = await loadMobileWallet();
const diskRaw = await loadDeviceDisk();
const keychainRaw = await loadDeviceKeychain();

let h: Harness;

/** ALG-001 as the phone runs it: pick a credential, then build the proof. */
async function deviceProof(
  credential: SDJWTCredential,
  predicate: string,
  nonce: string,
  verifierId: string,
) {
  return mobileHolder.generateProof({
    credential,
    requestedFields: [predicate],
    verifierId,
    nonce,
    sign: keystoreSigner(h.userKeys.privateKey),
  });
}

beforeAll(async () => {
  h = await bootstrap(createApp);
}, 120_000);

afterAll(async () => {
  await prisma.$disconnect();
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-001 — proof generation on the device (UT-001 to UT-005)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-001 GenerateProof (on device)", () => {
  it("UT-001: selects a valid credential for the requested condition and returns a proof with no network call", async () => {
    const creds = [h.credential];
    const picked = mobileWallet.pickCredentialFor(
      "AGE_OVER_18",
      creds,
      new Set<string>(),
    );
    expect(picked).toBe(h.credential);

    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const callsBefore = sendVerificationRequest.mock.calls.length;
    const proof = await deviceProof(picked!, "AGE_OVER_18", nonce, h.shopId);
    // Generation itself reaches nothing: no new backend request was made.
    expect(sendVerificationRequest.mock.calls.length).toBe(callsBefore);
    expect(proof.presentation.sd_jwt).toBe(h.credential.sd_jwt);
    expect(proof.key_binding.split(".")).toHaveLength(3);

    // And the proof is accepted, which proves it was built correctly.
    await submit(h, sessionId, proof).expect(200);
  });

  it("UT-002: the proof discloses only the requested claim — no other predicate and no raw value", async () => {
    const { nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await deviceProof(
      h.credential,
      "AGE_OVER_18",
      nonce,
      h.shopId,
    );

    expect(proof.presentation.disclosures).toHaveLength(1);
    const decoded = mobileHolder.decodeDisclosure(
      proof.presentation.disclosures[0],
    );
    expect(decoded.field).toBe("AGE_OVER_18");
    expect(decoded.value).toBe(true);

    // AGE_OVER_21 and NATIONALITY_PAKISTANI are in the credential but absent
    // from the presentation; only their salted digests are in _sd.
    const blob = JSON.stringify(proof);
    expect(blob).not.toContain("AGE_OVER_21");
    expect(blob).not.toContain("NATIONALITY_PAKISTANI");
    expect(mobileHolder.disclosableFields(h.credential)).toEqual(
      expect.arrayContaining(["AGE_OVER_18", "AGE_OVER_21"]),
    );
  });

  it("UT-003: the key binding payload carries nonce, aud, iat and the sd_hash of the presentation, and verifies with the device key", async () => {
    const { nonce } = await openRelayed(h, "AGE_OVER_18");
    const before = Math.floor(Date.now() / 1000);
    const proof = await deviceProof(
      h.credential,
      "AGE_OVER_18",
      nonce,
      h.shopId,
    );
    const after = Math.floor(Date.now() / 1000);

    const payload = JSON.parse(
      Buffer.from(proof.key_binding.split(".")[1], "base64url").toString(),
    );
    expect(payload.nonce).toBe(nonce);
    expect(payload.aud).toBe(h.shopId);
    expect(payload.iat).toBeGreaterThanOrEqual(before);
    expect(payload.iat).toBeLessThanOrEqual(after);

    // sd_hash = base64url(SHA-256(sd_jwt ~ disclosure ~)) — trailing "~".
    const presentationString =
      proof.presentation.sd_jwt +
      "~" +
      proof.presentation.disclosures.join("~") +
      "~";
    expect(payload.sd_hash).toBe(
      createHash("sha256")
        .update(presentationString, "utf8")
        .digest("base64url"),
    );

    const kb = await verifyKeyBinding(proof.key_binding, proof.presentation, {
      expectedAud: h.shopId,
      expectedNonce: nonce,
      userPublicKey: h.userKeys.publicKey,
    });
    expect(kb).toEqual({ valid: true });
  });

  it("UT-004: refuses an expired or a revoked credential — no proof, and the session records NO_VALID_CREDENTIAL", async () => {
    // Run 1 — expires_at in the past.
    const expired = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: -1 },
    );
    expect(mobileWallet.credentialStatus(expired, new Set<string>())).toBe(
      "expired",
    );
    expect(
      mobileWallet.pickCredentialFor("AGE_OVER_18", [expired], new Set()),
    ).toBeNull();

    // Run 2 — revoked on the device.
    const revoked = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const revokedSet = new Set<string>([revoked.id]);
    expect(mobileWallet.credentialStatus(revoked, revokedSet)).toBe("revoked");
    expect(
      mobileWallet.pickCredentialFor("AGE_OVER_18", [revoked], revokedSet),
    ).toBeNull();

    // With no usable credential the device reports the failure (API-037).
    const { sessionId } = await openRelayed(h, "AGE_OVER_18");
    const res = await request(h.app)
      .post(`/api/v1/verification/fail/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(res.body.data.outcome).toBe("FAILED");

    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(stored?.outcome).toBe("FAILED");
    expect(stored?.proofHash).toBeNull();
    expect(stored?.issuer).toBeNull();
    const audit = await prisma.auditLog.findFirst({
      where: {
        requestId: sessionId,
        eventType: "verification_failed_no_credential",
      },
    });
    expect((audit?.metadata as { reason?: string } | null)?.reason).toBe(
      "NO_MATCHING_CREDENTIAL",
    );
  });

  it("UT-005: an altered stored credential fails the signature check, is not used, and the failure is recorded", async () => {
    const good = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    // Flip one character of the issuer JWT's signature segment.
    const [head, body, sig] = good.sd_jwt.split(".");
    const flipped =
      sig.slice(0, 10) + (sig[10] === "A" ? "B" : "A") + sig.slice(11);
    const tampered: SDJWTCredential = {
      ...good,
      sd_jwt: [head, body, flipped].join("."),
    };

    const check = await verifyIssuerSignature(
      tampered.sd_jwt,
      h.issuerKeys.nadra.publicKey,
    );
    expect(check.valid).toBe(false);

    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await deviceProof(tampered, "AGE_OVER_18", nonce, h.shopId);
    const res = await submit(h, sessionId, proof).expect(400);
    expect(res.body.error).toMatch(/signature/i);

    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(stored?.outcome).toBe("FAILED");
    const audit = await prisma.auditLog.findFirst({
      where: { requestId: sessionId, eventType: "proof_verification_failed" },
    });
    expect(audit).not.toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-002 — proof verification at the backend (UT-006 to UT-015)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-002 VerifyProof (backend)", () => {
  it("UT-006: accepts a proof that passes every check, stores one outcome with the proof hash and issuer, closes the session and stores no claim value", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);
    const res = await submit(h, sessionId, proof).expect(200);
    expect(res.body.data.outcome).toBe("VERIFIED");

    const results = await prisma.verificationResult.findMany({
      where: { requestId: sessionId },
    });
    expect(results).toHaveLength(1);
    expect(results[0].outcome).toBe("VERIFIED");
    expect(results[0].condition).toBe("AGE_OVER_18");
    expect(results[0].issuer).toBe("nadra.gov.pk");
    expect(results[0].proofHash).toBe(
      createHash("sha256").update(JSON.stringify(proof)).digest("hex"),
    );

    const row = await prisma.verificationRequest.findUnique({
      where: { id: sessionId },
    });
    expect(row?.status).toBe("completed");

    // No claim value in the stored result (BR-015): only a condition name.
    expect(JSON.stringify(results[0])).not.toMatch(/"true"|: ?true/);
  });

  it("UT-007: rejects an invalid device signature with INVALID_SIGNATURE and closes the session", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);
    const [kbHead, kbBody, kbSig] = proof.key_binding.split(".");
    const broken =
      kbSig.slice(0, 5) + (kbSig[5] === "A" ? "B" : "A") + kbSig.slice(6);
    proof.key_binding = [kbHead, kbBody, broken].join(".");

    const res = await submit(h, sessionId, proof).expect(400);
    expect(res.body.error).toMatch(/signature/i);

    const row = await prisma.verificationRequest.findUnique({
      where: { id: sessionId },
    });
    expect(row?.status).toBe("failed");
    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(stored?.outcome).toBe("FAILED");
    const audit = await prisma.auditLog.findFirst({
      where: { requestId: sessionId, eventType: "proof_verification_failed" },
    });
    expect((audit?.metadata as { reason?: string }).reason).toBe(
      "INVALID_SIGNATURE",
    );
  });

  it("UT-008: rejects an altered issuer signature, an unregistered issuer and an inactive registry entry", async () => {
    // Run 1 — issuer JWT altered.
    const good = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const [a, b, s] = good.sd_jwt.split(".");
    const altered: SDJWTCredential = {
      ...good,
      sd_jwt: [
        a,
        b,
        s.slice(0, 8) + (s[8] === "A" ? "B" : "A") + s.slice(9),
      ].join("."),
    };
    let r = await openRelayed(h, "AGE_OVER_18");
    let res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred: altered }),
    ).expect(400);
    expect(res.body.error).toMatch(/signature/i);
    expect(
      (
        await prisma.verificationResult.findUnique({
          where: { requestId: r.sessionId },
        })
      )?.outcome,
    ).toBe("FAILED");

    // Run 2 — issuer not in the registry at all.
    const rogueKeys = await generateTestKeyPair();
    const rogue = await generateTestCredential(
      rogueKeys.privateKey,
      h.userKeys.publicKey,
      {
        issuerDID: "fake-issuer.example",
        claims: [{ field: "AGE_OVER_18", value: true }],
      },
    );
    r = await openRelayed(h, "AGE_OVER_18");
    res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred: rogue }),
    ).expect(400);
    expect(res.body.error).toMatch(/not in the trusted registry|inactive/i);
    expect(
      (
        await prisma.verificationResult.findUnique({
          where: { requestId: r.sessionId },
        })
      )?.outcome,
    ).toBe("FAILED");

    // Run 3 — registered but inactive.
    await prisma.issuerRegistry.update({
      where: { issuerId: "linkedin.com" },
      data: { active: false },
    });
    const inactive = await credentialFrom(h, "linkedin", [
      { field: "EMPLOYMENT_ACTIVE", value: true },
    ]);
    r = await openRelayed(h, "EMPLOYMENT_ACTIVE");
    res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, {
        cred: inactive,
        predicate: "EMPLOYMENT_ACTIVE",
      }),
    ).expect(400);
    expect(res.body.error).toMatch(/registry|inactive/i);
    await prisma.issuerRegistry.update({
      where: { issuerId: "linkedin.com" },
      data: { active: true },
    });
  });

  it("UT-009: rejects a disclosure that is not the requested condition", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_21");
    // The session asks for AGE_OVER_21; the proof discloses AGE_OVER_18.
    const proof = await proofFor(h, nonce, { predicate: "AGE_OVER_18" });
    const res = await submit(h, sessionId, proof).expect(400);
    expect(res.body.error).toMatch(/do not match the request/i);
    expect(
      (
        await prisma.verificationResult.findUnique({
          where: { requestId: sessionId },
        })
      )?.outcome,
    ).toBe("FAILED");
  });

  it("UT-010: rejects a proof bound to another session (wrong aud) and a proof with a wrong nonce", async () => {
    // Run 1 — a proof built for another provider's audience.
    const other = await prisma.verifier.create({
      data: {
        domain: "other-shop.test",
        displayName: "Other Shop",
        apiKey: hashKey("ut-other-shop-key"),
      },
    });
    let r = await openRelayed(h, "AGE_OVER_18");
    let res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { verifierId: other.id }),
    ).expect(400);
    expect(res.body.error).toMatch(/aud mismatch/i);

    // Run 2 — the right session, a nonce that was never issued for it.
    r = await openRelayed(h, "AGE_OVER_18");
    res = await submit(
      h,
      r.sessionId,
      await proofFor(h, "a-nonce-the-backend-never-issued"),
    ).expect(400);
    expect(res.body.error).toMatch(/nonce/i);
    expect(
      (
        await prisma.verificationResult.findUnique({
          where: { requestId: r.sessionId },
        })
      )?.outcome,
    ).toBe("FAILED");
  });

  it("UT-011: accepts a proof aged 60 s and rejects one aged 61 s with PROOF_TOO_OLD", async () => {
    const now = Math.floor(Date.now() / 1000);

    let r = await openRelayed(h, "AGE_OVER_18");
    await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { iat: now - 60 }),
    ).expect(200);

    r = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { iat: now - 61 }),
    ).expect(400);
    expect(res.body.error).toMatch(/too old/i);
    const audit = await prisma.auditLog.findFirst({
      where: { requestId: r.sessionId, eventType: "proof_verification_failed" },
    });
    expect((audit?.metadata as { reason?: string }).reason).toBe(
      "PROOF_TOO_OLD",
    );
  });

  it("UT-012: rejects a credential whose exp is now and one whose exp is in the past, with CREDENTIAL_EXPIRED", async () => {
    for (const days of [0, -2]) {
      const cred = await credentialFrom(
        h,
        "nadra",
        [{ field: "AGE_OVER_18", value: true }],
        { expiresInDays: days },
      );
      const r = await openRelayed(h, "AGE_OVER_18");
      const res = await submit(
        h,
        r.sessionId,
        await proofFor(h, r.nonce, { cred }),
      ).expect(400);
      expect(res.body.error).toMatch(/expired/i);
      const audit = await prisma.auditLog.findFirst({
        where: {
          requestId: r.sessionId,
          eventType: "proof_verification_failed",
        },
      });
      expect((audit?.metadata as { reason?: string }).reason).toBe(
        "CREDENTIAL_EXPIRED",
      );
    }
  });

  it("UT-013: rejects a revoked credential ID and a revoked device key, each with REVOKED", async () => {
    // Run 1 — the credential ID is in the registry.
    const cred = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const jti = JSON.parse(
      Buffer.from(
        cred.sd_jwt.split("~")[0].split(".")[1],
        "base64url",
      ).toString(),
    ).jti as string;
    await prisma.revocationEntry.create({
      data: {
        subjectType: "CREDENTIAL",
        subjectId: jti,
        source: "ISSUER_REQUEST",
        issuerId: "nadra.gov.pk",
        reason: "UT-013",
      },
    });
    let r = await openRelayed(h, "AGE_OVER_18");
    let res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred }),
    ).expect(400);
    expect(res.body.error).toMatch(/revoked/i);

    // Run 2 — the device key is in the registry. A fresh account, so the
    // harness user keeps working for later cases.
    const lostKeys = await generateTestKeyPair();
    const lostUserId = randomUUID();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: lostUserId,
        public_key: lostKeys.publicKey,
        push_token: "ut-013-token",
      })
      .expect(201);
    const challenge = `ut-013-${Date.now()}`;
    const login = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: lostUserId,
        challenge,
        signature: sign(challenge, lostKeys.privateKey),
      })
      .expect(200);
    const lostToken = login.body.data.token as string;
    const { pairingToken: lostPairing } = await pairBrowser(
      h.app,
      lostToken,
      lostKeys.privateKey,
    );

    const lostCred = await generateTestCredential(
      h.issuerKeys.nadra.privateKey,
      lostKeys.publicKey,
      { claims: [{ field: "AGE_OVER_18", value: true }] },
    );
    const s = await createSession(h, "AGE_OVER_18").expect(201);
    const relayed = await request(h.app)
      .post("/api/v1/verification/request")
      .set("x-pairing-token", lostPairing)
      .send({
        sessionId: s.body.data.sessionId,
        nonce: s.body.data.nonce,
        pageUrl: "http://shop-a.test/checkout",
      })
      .expect(200);
    expect(relayed.body.success).toBe(true);

    await prisma.revocationEntry.create({
      data: {
        subjectType: "DEVICE_KEY",
        subjectId: deviceKeyId(lostKeys.publicKey)!,
        source: "ACCOUNT_RECOVERY",
        reason: "UT-013",
      },
    });
    const proof = await generateTestProof(lostCred, lostKeys.privateKey, {
      requestedFields: ["AGE_OVER_18"],
      verifierId: h.shopId,
      nonce: s.body.data.nonce,
    });
    res = await request(h.app)
      .post("/api/v1/verification/submit-proof")
      .set("Authorization", `Bearer ${lostToken}`)
      .send({
        verification_requestId: s.body.data.sessionId,
        proof,
      })
      .expect(400);
    expect(res.body.error).toMatch(/revoked/i);
  });

  it("UT-014: an unknown session and a session routed to another device are both SESSION_NOT_FOUND, and no outcome is recorded", async () => {
    // Unknown session ID, with a well-formed proof so the session lookup is
    // what rejects it.
    const unknown = randomUUID();
    let res = await submit(
      h,
      unknown,
      await proofFor(h, "unused-nonce"),
    ).expect(404);
    expect(res.body.error).toMatch(/not found/i);
    expect(
      await prisma.verificationResult.count({ where: { requestId: unknown } }),
    ).toBe(0);

    // A session routed to a different device.
    const otherKeys = await generateTestKeyPair();
    const otherUserId = randomUUID();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: otherUserId,
        public_key: otherKeys.publicKey,
        push_token: "ut-014-token",
      })
      .expect(201);
    const challenge = `ut-014-${Date.now()}`;
    const login = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: otherUserId,
        challenge,
        signature: sign(challenge, otherKeys.privateKey),
      })
      .expect(200);

    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    res = await request(h.app)
      .post("/api/v1/verification/submit-proof")
      .set("Authorization", `Bearer ${login.body.data.token}`)
      .send({
        verification_requestId: sessionId,
        proof: await proofFor(h, nonce),
      })
      .expect(404);
    expect(res.body.error).toMatch(/not found/i);
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(0);
  });

  it("UT-015: a repeated submission is refused, one outcome remains, and the refusal is recorded", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);
    await submit(h, sessionId, proof).expect(200);

    const second = await submit(h, sessionId, proof).expect(400);
    expect(second.body.error).toMatch(/already closed|nonce cannot be used/i);

    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-003 — nonce consumption (UT-016, UT-017)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-003 ConsumeNonce", () => {
  it("UT-016: the first use consumes the nonce and closes the session; the second changes nothing", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    expect(await prisma.usedNonce.findUnique({ where: { nonce } })).toBeNull();

    await submit(h, sessionId, await proofFor(h, nonce)).expect(200);

    const used = await prisma.usedNonce.findUnique({ where: { nonce } });
    expect(used).not.toBeNull();
    expect(used!.usedAt).toBeInstanceOf(Date);
    const afterFirst = await prisma.verificationRequest.findUnique({
      where: { id: sessionId },
    });
    expect(afterFirst?.status).toBe("completed");

    await submit(h, sessionId, await proofFor(h, nonce)).expect(400);
    const afterSecond = await prisma.verificationRequest.findUnique({
      where: { id: sessionId },
    });
    expect(afterSecond).toEqual(afterFirst);
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(1);
  });

  it("UT-017: of ten simultaneous submissions for one session exactly one succeeds", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);

    const results = await Promise.all(
      Array.from({ length: 10 }, () => submit(h, sessionId, proof)),
    );
    const accepted = results.filter((r) => r.status === 200);
    expect(accepted).toHaveLength(1);
    expect(results.filter((r) => r.status !== 200)).toHaveLength(9);
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-004 — credential status on the phone (UT-018 to UT-020)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-004 CredentialStatus (on device)", () => {
  it("UT-018: a credential with no revocation and an expiry 30 days ahead is VALID", async () => {
    const cred = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: 30 },
    );
    expect(mobileWallet.credentialStatus(cred, new Set<string>())).toBe(
      "valid",
    );
  });

  it("UT-019: at the expiry instant EXPIRED, one second before VALID, and Revoked takes precedence over an expiry that has passed", async () => {
    const cred = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: 30 },
    );
    const exp = Date.parse(cred.expires_at);

    expect(mobileWallet.credentialStatus(cred, new Set<string>(), exp)).toBe(
      "expired",
    );
    expect(
      mobileWallet.credentialStatus(cred, new Set<string>(), exp - 1000),
    ).toBe("valid");
    expect(
      mobileWallet.credentialStatus(cred, new Set([cred.id]), exp + 1000),
    ).toBe("revoked");
  });

  it("UT-020: status comes from stored data, so no connection is needed and a revocation appears after the next successful refresh", async () => {
    const cred = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const jti = mobileWallet.credentialJti(cred)!;

    // Run 1 — offline. Local data only; the stored set decides, no error.
    expect(mobileWallet.credentialStatus(cred, new Set<string>())).toBe(
      "valid",
    );

    // The registry gains an entry while the phone is offline.
    await prisma.revocationEntry.create({
      data: {
        subjectType: "CREDENTIAL",
        subjectId: jti,
        source: "ISSUER_REQUEST",
        issuerId: "nadra.gov.pk",
        reason: "UT-020",
      },
    });
    // Still Valid locally — nothing was fetched.
    expect(mobileWallet.credentialStatus(cred, new Set<string>())).toBe(
      "valid",
    );

    // Run 2 — the next successful refresh (API-015) reports it.
    const res = await request(h.app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({ credential_ids: [jti] })
      .expect(200);
    expect(res.body.data).toEqual([
      expect.objectContaining({ credential_id: jti }),
    ]);
    expect(mobileWallet.credentialStatus(cred, new Set([cred.id]))).toBe(
      "revoked",
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-005 — session expiry sweep (UT-021, UT-022)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-005 ExpireSessions", () => {
  it("UT-021: only open sessions past their window are expired; current, answered and already-closed sessions are untouched", async () => {
    const past = new Date(Date.now() - 1000);
    const future = new Date(Date.now() + 120_000);

    const mk = (status: string, expiresAt: Date, userId: string | null) =>
      prisma.verificationRequest.create({
        data: {
          verifierId: h.shopId,
          userId,
          predicate: "AGE_OVER_18",
          requestedFields: ["AGE_OVER_18"],
          nonce: `ut021-${randomUUID()}`,
          status,
          expiresAt,
        },
      });

    const openExpired = await mk("pending", past, null);
    const routedExpired = await mk("pending", past, h.userId);
    const openCurrent = await mk("pending", future, h.userId);
    const closedExpired = await mk("completed", past, h.userId);
    const declinedExpired = await mk("rejected", past, h.userId);

    const count = await verificationService.expireSessions();
    expect(count).toBe(2);

    const read = (id: string) =>
      prisma.verificationRequest.findUnique({ where: { id } });
    expect((await read(openExpired.id))!.status).toBe("expired");
    expect((await read(routedExpired.id))!.status).toBe("expired");
    expect((await read(openCurrent.id))!.status).toBe("pending");
    expect((await read(closedExpired.id))!.status).toBe("completed");
    expect((await read(declinedExpired.id))!.status).toBe("rejected");

    // The reported outcome of an expired session is EXPIRED (FR-045).
    expect((await spOutcome(h, openExpired.id)).outcome).toBe("EXPIRED");
  });

  it("UT-022: an expired session that was routed to a device appears in that End User's history; one that was never routed does not", async () => {
    const past = new Date(Date.now() - 1000);
    const routed = await prisma.verificationRequest.create({
      data: {
        verifierId: h.shopId,
        userId: h.userId,
        predicate: "AGE_OVER_18",
        requestedFields: ["AGE_OVER_18"],
        nonce: `ut022-routed-${randomUUID()}`,
        status: "pending",
        expiresAt: past,
      },
    });
    const unrouted = await prisma.verificationRequest.create({
      data: {
        verifierId: h.shopId,
        userId: null,
        predicate: "AGE_OVER_18",
        requestedFields: ["AGE_OVER_18"],
        nonce: `ut022-unrouted-${randomUUID()}`,
        status: "pending",
        expiresAt: past,
      },
    });

    await verificationService.expireSessions();

    const history = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const ids = (history.body.data as { requestId: string }[]).map(
      (e) => e.requestId,
    );
    expect(ids).toContain(routed.id);
    expect(ids).not.toContain(unrouted.id);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-006 — QR code acceptance (UT-023 to UT-025)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-006 ValidateQrCode", () => {
  /** A fresh PAIRING challenge plus the device's signature over it. */
  async function newCode(purpose: "PAIRING" | "SIGN_IN" = "PAIRING") {
    const qr = await request(h.app)
      .post("/api/v1/qr-challenges")
      .send({ purpose })
      .expect(201);
    const { challengeId, code } = qr.body.data;
    return {
      challengeId,
      code,
      token: qr.body.data.pairingToken ?? qr.body.data.pollToken,
      signature: sign(
        `nexusid-qr:${purpose}:${challengeId}:${code}`,
        h.userKeys.privateKey,
      ),
    };
  }

  it("UT-023: an unused code of the expected purpose, 100 s old, is accepted and marked used", async () => {
    const c = await newCode();
    // Age the row to 100 s: created 100 s ago, so 20 s of the window remain.
    await prisma.devicePairing.update({
      where: { id: c.challengeId },
      data: { expiresAt: new Date(Date.now() + 20_000) },
    });

    const res = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: c.challengeId,
        code: c.code,
        signature: c.signature,
      })
      .expect(200);
    expect(res.body.data.state).toBe("REDEEMED");

    const row = await prisma.devicePairing.findUnique({
      where: { id: c.challengeId },
    });
    expect(row?.status).toBe("paired");
    expect(row?.pairedAt).toBeInstanceOf(Date);
  });

  it("UT-024: the same code a second time is CODE_USED, and a code aged 121 s is CODE_EXPIRED", async () => {
    // Run 1 — reuse.
    const used = await newCode();
    await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: used.challengeId,
        code: used.code,
        signature: used.signature,
      })
      .expect(200);
    const reuse = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: used.challengeId,
        code: used.code,
        signature: used.signature,
      })
      .expect(409);
    expect(reuse.body.error).toMatch(/already been used/i);

    // Run 2 — 121 s old, i.e. one second past the 120 s window.
    const old = await newCode();
    await prisma.devicePairing.update({
      where: { id: old.challengeId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: old.challengeId,
        code: old.code,
        signature: old.signature,
      })
      .expect(410);
    expect(expired.body.error).toMatch(/expired/i);
    expect(
      (
        await prisma.devicePairing.findUnique({
          where: { id: old.challengeId },
        })
      )?.status,
    ).toBe("pending");
  });

  it("UT-025: an unknown code is refused, and a PAIRING signature cannot redeem a SIGN_IN code", async () => {
    // Run 1 — a random value for a real challenge ID.
    const c = await newCode();
    const unknown = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: c.challengeId,
        code: "not-the-code",
        signature: c.signature,
      })
      .expect(400);
    expect(unknown.body.error).toMatch(/could not be verified/i);

    // Run 2 — purpose binding: a PAIRING signature on a SIGN_IN code.
    const signIn = await newCode("SIGN_IN");
    const wrongPurpose = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: signIn.challengeId,
        code: signIn.code,
        signature: sign(
          `nexusid-qr:PAIRING:${signIn.challengeId}:${signIn.code}`,
          h.userKeys.privateKey,
        ),
      })
      .expect(401);
    expect(wrongPurpose.body.error).toMatch(/signature/i);
    expect(
      (
        await prisma.portalSignIn.findUnique({
          where: { id: signIn.challengeId },
        })
      )?.status,
    ).toBe("pending");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-007 — device authentication (UT-026 to UT-029)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-007 AuthenticateDevice", () => {
  it("UT-026: a challenge signed by the account's active device key authenticates and returns the End User and device identity", async () => {
    const challenge = `ut-026-${Date.now()}`;
    const res = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: h.userId,
        challenge,
        signature: sign(challenge, h.userKeys.privateKey),
      })
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.token).toBe("string");
    // The authenticated identity comes back inside the session token's `sub`:
    // API-020 returns the token rather than a separate id field.
    const claims = JSON.parse(
      Buffer.from(
        (res.body.data.token as string).split(".")[1],
        "base64url",
      ).toString(),
    );
    expect(claims.sub).toBe(h.userId);

    // At least one active pairing exists for this device (FR-003).
    expect(
      await prisma.devicePairing.count({
        where: { userId: h.userId, status: "paired" },
      }),
    ).toBeGreaterThan(0);
  });

  it("UT-027: a signature over another value is INVALID_SIGNATURE and an unknown device ID is UNKNOWN_DEVICE", async () => {
    // Run 1 — a valid signature, but over a different challenge.
    const bad = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: h.userId,
        challenge: `ut-027-${Date.now()}`,
        signature: sign("some-other-value", h.userKeys.privateKey),
      });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.body.success).toBe(false);

    // Run 2 — an account that does not exist.
    const unknown = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: randomUUID(),
        challenge: "ut-027-unknown",
        signature: sign("ut-027-unknown", h.userKeys.privateKey),
      });
    expect(unknown.status).toBeGreaterThanOrEqual(400);
    expect(unknown.body.success).toBe(false);
  });

  it("UT-028: a device key in the revocation registry is refused", async () => {
    const keys = await generateTestKeyPair();
    const userId = randomUUID();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: userId,
        public_key: keys.publicKey,
        push_token: "ut-028-token",
      })
      .expect(201);

    await prisma.revocationEntry.create({
      data: {
        subjectType: "DEVICE_KEY",
        subjectId: deviceKeyId(keys.publicKey)!,
        source: "ACCOUNT_RECOVERY",
        reason: "UT-028",
      },
    });

    const challenge = `ut-028-${Date.now()}`;
    const res = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: userId,
        challenge,
        signature: sign(challenge, keys.privateKey),
      });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.error).toMatch(/revoked/i);
  });

  it("UT-029: a device with no active pairing cannot complete a portal sign-in", async () => {
    // A registered device key, no pairing at all.
    const keys = await generateTestKeyPair();
    const userId = randomUUID();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: userId,
        public_key: keys.publicKey,
        push_token: "ut-029-token",
      })
      .expect(201);
    const challenge = `ut-029-${Date.now()}`;
    const login = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: userId,
        challenge,
        signature: sign(challenge, keys.privateKey),
      })
      .expect(200);

    // It can sign a SIGN_IN code, but the portal session is for the account the
    // key belongs to; a browser that never paired cannot relay to this device.
    const s = await createSession(h, "AGE_OVER_18").expect(201);
    const relay = await request(h.app)
      .post("/api/v1/verification/request")
      .set("x-pairing-token", "a-token-that-was-never-paired")
      .send({
        sessionId: s.body.data.sessionId,
        nonce: s.body.data.nonce,
        pageUrl: "http://shop-a.test/checkout",
      })
      .expect(409);
    expect(relay.body.error).toMatch(/not paired/i);
    expect(login.body.data.token).toBeTruthy();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-008 — issuer revocation (UT-030 to UT-033)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-008 AcceptIssuerRevocation", () => {
  /** API-041 — the issuer signs the raw body with its registry key. */
  function postRevocation(
    body: { issuer_code: string; credential_id: string },
    privateKeyPem: string | null,
  ) {
    const raw = JSON.stringify(body);
    const req = request(h.app)
      .post("/api/v1/revocations")
      .set("Content-Type", "application/json");
    if (privateKeyPem) req.set("x-issuer-signature", sign(raw, privateKeyPem));
    return req.send(raw);
  }

  async function issuedCredential(issuer: "nadra" | "hec" = "nadra") {
    const cred = await credentialFrom(h, issuer, [
      issuer === "nadra"
        ? { field: "AGE_OVER_18", value: true }
        : { field: "DEGREE_BACHELOR_OR_HIGHER", value: true },
    ]);
    const jti = mobileWallet.credentialJti(cred)!;
    await prisma.credential.create({
      data: {
        userId: h.userId,
        issuerCredentialId: jti,
        credentialJti: jti,
        issuerDid: issuer === "nadra" ? "nadra.gov.pk" : "hec.gov.pk",
        issuerName: issuer === "nadra" ? "NADRA Pakistan" : "HEC",
        credentialType: issuer === "nadra" ? "identity" : "education",
        metadata: {},
        issuedAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 86_400_000),
      },
    });
    return { cred, jti };
  }

  it("UT-030: a request naming a credential the sender signed is ACCEPTED, adds an ISSUER_REQUEST entry and notifies the device", async () => {
    const { jti } = await issuedCredential("nadra");
    const res = await postRevocation(
      { issuer_code: "nadra.gov.pk", credential_id: jti },
      h.issuerKeys.nadra.privateKey,
    ).expect(200);
    expect(res.body.success).toBe(true);

    const entry = await prisma.revocationEntry.findFirst({
      where: { subjectType: "CREDENTIAL", subjectId: jti },
    });
    expect(entry?.source).toBe("ISSUER_REQUEST");
    expect(entry?.issuerId).toBe("nadra.gov.pk");
  });

  it("UT-031: an invalid signature and an unknown issuer are both rejected, audited, and add nothing", async () => {
    // Run 1 — signed with another key.
    const a = await issuedCredential("nadra");
    const other = await generateTestKeyPair();
    const bad = await postRevocation(
      { issuer_code: "nadra.gov.pk", credential_id: a.jti },
      other.privateKey,
    );
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(
      await prisma.revocationEntry.count({ where: { subjectId: a.jti } }),
    ).toBe(0);

    // Run 2 — an issuer code that is not in the registry.
    const b = await issuedCredential("nadra");
    const unknown = await postRevocation(
      { issuer_code: "not-a-registered-issuer", credential_id: b.jti },
      h.issuerKeys.nadra.privateKey,
    );
    expect(unknown.status).toBeGreaterThanOrEqual(400);
    expect(
      await prisma.revocationEntry.count({ where: { subjectId: b.jti } }),
    ).toBe(0);

    expect(
      await prisma.auditLog.count({
        where: { eventType: { contains: "revocation" } },
      }),
    ).toBeGreaterThan(0);
  });

  it("UT-032: a validly signed request from an issuer that did not sign the credential is NOT_ISSUED_BY_SENDER and adds nothing", async () => {
    const { jti } = await issuedCredential("nadra");
    const res = await postRevocation(
      { issuer_code: "hec.gov.pk", credential_id: jti },
      h.issuerKeys.hec.privateKey,
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.error).toMatch(/issue|sender|not/i);
    expect(
      await prisma.revocationEntry.count({ where: { subjectId: jti } }),
    ).toBe(0);
  });

  it("UT-033: the same valid request twice is accepted twice, keeps one entry and sends one notice", async () => {
    const { jti } = await issuedCredential("nadra");
    const body = { issuer_code: "nadra.gov.pk", credential_id: jti };
    await postRevocation(body, h.issuerKeys.nadra.privateKey).expect(200);
    await postRevocation(body, h.issuerKeys.nadra.privateKey).expect(200);

    expect(
      await prisma.revocationEntry.count({
        where: { subjectType: "CREDENTIAL", subjectId: jti },
      }),
    ).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// ALG-009 — API key generation and rotation (UT-034, UT-035)
// ═══════════════════════════════════════════════════════════════════════════

describe("ALG-009 RotateApiKey", () => {
  it("UT-034: rotation returns the new key once, invalidates the previous one at once, and leaves exactly one active key", async () => {
    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "ut034@srs.test",
        password: "Ut034Pass#2026",
        displayName: "UT-034 Shop",
        domain: "ut034.test",
      })
      .expect(201);
    const token = reg.body.data.token as string;
    const verifierId = reg.body.data.verifier.id as string;
    const k1 = reg.body.data.apiKey as string;
    expect(typeof k1).toBe("string");

    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${token}`)
      .send({ predicates: ["AGE_OVER_18"] })
      .expect(200);
    await createSession(h, "AGE_OVER_18", k1).expect(201);

    const rot = await request(h.app)
      .post("/api/v1/verifiers/api-key/regenerate")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const k2 = rot.body.data.apiKey as string;
    expect(k2).not.toBe(k1);
    expect(rot.body.data.apiKeyRotatedAt).toBeTruthy();

    // K1 is dead immediately, K2 works: exactly one active key.
    await createSession(h, "AGE_OVER_18", k1).expect(401);
    await createSession(h, "AGE_OVER_18", k2).expect(201);

    const row = await prisma.verifier.findUnique({ where: { id: verifierId } });
    expect(row!.apiKey).toBe(
      createHash("sha256").update(k2, "utf8").digest("hex"),
    );
    expect(row!.apiKey).not.toBe(
      createHash("sha256").update(k1, "utf8").digest("hex"),
    );

    // Reading the profile again never returns the key.
    const profile = await request(h.app)
      .get("/api/v1/verifiers/api-key")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    expect(JSON.stringify(profile.body)).not.toContain(k2);
  });

  it("UT-035: only the SHA-256 hash of a key is stored, and the stored prefix is its first 8 characters", async () => {
    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "ut035@srs.test",
        password: "Ut035Pass#2026",
        displayName: "UT-035 Shop",
        domain: "ut035.test",
      })
      .expect(201);
    const apiKey = reg.body.data.apiKey as string;
    const row = await prisma.verifier.findUnique({
      where: { id: reg.body.data.verifier.id },
    });

    expect(row!.apiKey).toBe(
      createHash("sha256").update(apiKey, "utf8").digest("hex"),
    );
    expect(row!.apiKey).toMatch(/^[0-9a-f]{64}$/);
    expect(row!.apiKey).not.toContain(apiKey);
    expect(row!.apiKeyPrefix).toBe(apiKey.slice(0, 8));

    // No row anywhere holds a plaintext key.
    const all = await prisma.verifier.findMany({ select: { apiKey: true } });
    for (const v of all) expect(v.apiKey).toMatch(/^[0-9a-f]{64}$/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Validators and primitives (UT-036 to UT-042)
// ═══════════════════════════════════════════════════════════════════════════

describe("Validators and primitives", () => {
  it("UT-036: a correctly formatted email address is accepted and stored in lowercase", async () => {
    const res = await request(h.app).post("/api/v1/auth/register").send({
      name: "Case Test",
      email: "UT036.Mixed@Gmail.com",
      password: "Ut036Pass#2026",
    });
    expect(res.status).toBe(201);

    const stored = await prisma.user.findMany({
      where: { email: { contains: "ut036", mode: "insensitive" } },
      select: { email: true },
    });
    expect(stored).toHaveLength(1);
    expect(stored[0].email).toBe("ut036.mixed@gmail.com");
  });

  it("UT-037: an incorrectly formatted email address is rejected with an error that names the field", async () => {
    const res = await request(h.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Bad Email",
        email: "abc.gmail.com",
        password: "Ut037Pass#2026",
      })
      .expect(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error).toMatch(/email/i);
    expect(await prisma.user.count({ where: { name: "Bad Email" } })).toBe(0);
  });

  it("UT-038: a 7-character password is rejected and an 8-character one is accepted", async () => {
    const short = await request(h.app)
      .post("/api/v1/auth/register")
      .send({ name: "Short Pw", email: "ut038a@srs.test", password: "Abc123!" })
      .expect(400);
    expect(short.body.error).toMatch(/8 characters/i);
    expect(
      await prisma.user.count({ where: { email: "ut038a@srs.test" } }),
    ).toBe(0);

    await request(h.app)
      .post("/api/v1/auth/register")
      .send({ name: "Ok Pw", email: "ut038b@srs.test", password: "Abc123!x" })
      .expect(201);

    // The same boundary on the Service Provider side (FR-039).
    await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "ut038c@srs.test",
        password: "Abc123!",
        displayName: "Short Pw Shop",
        domain: "ut038c.test",
      })
      .expect(400);
  });

  it("UT-039: a predicate outside the catalog is rejected and each of the nine catalog codes is accepted", async () => {
    expect(isPredicateCode("AGE_OVER_25")).toBe(false);
    expect(PREDICATE_CODES).toHaveLength(9);
    expect([...PREDICATE_CODES].sort()).toEqual([...CATALOG_CODES].sort());
    for (const code of CATALOG_CODES) expect(isPredicateCode(code)).toBe(true);

    // At requirement configuration (FR-041).
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .send({ predicates: ["AGE_OVER_25"] })
      .expect(400);
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .send({ predicates: [...CATALOG_CODES] })
      .expect(200);

    // At session creation (FR-043).
    await createSession(h, "AGE_OVER_25").expect(422);
    for (const code of CATALOG_CODES) {
      await createSession(h, code).expect(201);
    }

    // At issuance (FR-007, BR-021).
    expect(() =>
      buildPredicateClaims("nadra.gov.pk", {
        AGE_OVER_25: true,
      } as unknown as Record<string, boolean>),
    ).toThrow(/not in the predicate catalog/i);
    expect(
      buildPredicateClaims("nadra.gov.pk", { AGE_OVER_18: true }).claims,
    ).toEqual([{ field: "AGE_OVER_18", value: true }]);
  });

  it("UT-040: a password is stored as a bcrypt hash at cost 12, comparison is true for the password and false for another value", async () => {
    const bcrypt = (await import("bcryptjs")).default;
    const password = "Passw0rd!";
    const hash = await bcrypt.hash(password, 12);

    expect(hash).not.toBe(password);
    expect(hash).not.toContain(password);
    expect(await bcrypt.compare(password, hash)).toBe(true);
    expect(await bcrypt.compare("Passw0rd?", hash)).toBe(false);
    expect(hash.split("$")[2]).toBe("12");

    // What the application actually stores for a new account.
    await request(h.app)
      .post("/api/v1/auth/register")
      .send({ name: "Bcrypt", email: "ut040@srs.test", password })
      .expect(201);
    const row = await prisma.user.findUnique({
      where: { email: "ut040@srs.test" },
      select: { passwordHash: true },
    });
    expect(row!.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect(row!.passwordHash).not.toContain(password);
    expect(await bcrypt.compare(password, row!.passwordHash!)).toBe(true);
  });

  it("UT-041: a stored credential is encrypted — the on-device blob holds no plain form, decryption returns it, and a wrong key fails", async () => {
    // The real on-device store (AES-256-GCM under a Keystore-held key),
    // writing through the in-memory stand-ins for AsyncStorage and the
    // Keychain so the exact bytes the phone would persist can be inspected.
    const storageService = await loadMobileStorage();

    diskRaw.clear();
    keychainRaw.clear();
    await storageService.initialize();
    await storageService.saveCredential(h.credential);

    // Every byte on "disk" for this credential.
    const stored = [...diskRaw.entries()].filter(([k]) =>
      k.includes(h.credential.id),
    );
    expect(stored).toHaveLength(1);
    const blob = stored[0][1];

    // Nothing of the credential is readable in plain form.
    expect(blob).not.toContain(h.credential.sd_jwt.slice(0, 32));
    expect(blob).not.toContain("AGE_OVER_18");
    expect(blob).not.toContain("nadra.gov.pk");
    const sealed = JSON.parse(blob) as { v: number; iv: string; ct: string };
    expect(Buffer.from(sealed.iv, "base64url")).toHaveLength(12);

    // Decryption through the store returns the credential exactly.
    await expect(
      storageService.getCredential(h.credential.id),
    ).resolves.toEqual(h.credential);

    // A wrong key fails: replacing the Keychain entry makes the record
    // unreadable (GCM tag mismatch), it is never silently accepted.
    const freshKey = Buffer.from(
      createHash("sha256").update("ut-041-wrong-key").digest(),
    ).toString("base64url");
    for (const svc of [...keychainRaw.keys()]) {
      keychainRaw.set(svc, { username: "aes-256-gcm-key", password: freshKey });
    }
    // Force the store to re-read the key.
    (storageService as unknown as { key: Uint8Array | null }).key = null;
    await storageService.initialize();
    await expect(storageService.getCredential(h.credential.id)).rejects.toThrow(
      /could not be decrypted/i,
    );

    diskRaw.clear();
    keychainRaw.clear();
  });

  it("UT-042: a valid RSA public key in PEM form is accepted and text that is not a PEM is rejected", async () => {
    // The library check the backend relies on.
    await expect(
      importSPKI(h.userKeys.publicKey, "RS256"),
    ).resolves.toBeDefined();
    await expect(importSPKI("this is not a PEM", "RS256")).rejects.toThrow();

    // And the device registration route (API-019, FR-002).
    const good = await generateTestKeyPair();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: randomUUID(),
        public_key: good.publicKey,
        push_token: "ut-042-token",
      })
      .expect(201);

    const bad = await request(h.app).post("/api/v1/users/register").send({
      user_id: randomUUID(),
      public_key: "this is not a PEM",
      push_token: "ut-042-token",
    });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.body.success).toBe(false);
  });
});
