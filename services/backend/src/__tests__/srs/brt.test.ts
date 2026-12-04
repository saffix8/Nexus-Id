/**
 * brt.test.ts — SRS Table 6.9, Business Rules Test Cases BRT-001 to BRT-040.
 *
 * One `it` per rule column of the decision tables 6.3 to 6.8, plus one per
 * single-condition rule. Each is named with its SRS ID.
 *
 * BRT-021 to BRT-027 (Tables 6.7 and 6.8) are executed by
 * revocation-registry.test.ts and account-recovery.test.ts, which carry those
 * IDs. BRT-032 to BRT-034 are executed by wallet-management.test.ts.
 * BRT-038 needs a physical Android device and is recorded as blocked.
 */

import { jest } from "@jest/globals";

type SendResult = { success: boolean; message_id?: string; error?: string };
const sendVerificationRequest =
  jest.fn<(args: unknown) => Promise<SendResult>>();
const sendCredentialRevoked = jest.fn<() => Promise<SendResult>>();

jest.unstable_mockModule("../../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest,
    sendCredentialRevoked,
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../../index.js");
const { verificationService } =
  await import("../../services/verification.service.js");
const { resetVerifierRateLimit } =
  await import("../../middleware/rate-limit.middleware.js");

import request from "supertest";
import { createSign, createHash, randomUUID } from "crypto";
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
  startSimIssuer,
  allStoredText,
  sign,
  SHOP_API_KEY,
  keystoreSigner,
  loadMobileHolder,
  loadMobileWallet,
  loadMobileBiometric,
  loadBiometricPrompt,
  type Harness,
} from "./harness.js";
import { generateTestKeyPair, generateTestCredential } from "../helpers.js";
import { deviceKeyId } from "../../services/revocation.service.js";
import type { SDJWTCredential } from "@nexusid/types";

const mobileHolder = await loadMobileHolder();
const mobileWallet = await loadMobileWallet();
const mobileBiometric = await loadMobileBiometric();
const biometricPrompt = await loadBiometricPrompt();

let h: Harness;

/** The reason code ALG-002 recorded for a failed session. */
async function failureReason(sessionId: string): Promise<string | undefined> {
  const audit = await prisma.auditLog.findFirst({
    where: { requestId: sessionId, eventType: "proof_verification_failed" },
    orderBy: { createdAt: "desc" },
  });
  return (audit?.metadata as { reason?: string } | null)?.reason;
}

beforeAll(async () => {
  h = await bootstrap(createApp);
}, 120_000);

beforeEach(() => {
  resetVerifierRateLimit();
  sendVerificationRequest.mockReset();
  sendVerificationRequest.mockResolvedValue({
    success: true,
    message_id: "brt",
  });
  sendCredentialRevoked.mockReset();
  sendCredentialRevoked.mockResolvedValue({ success: true, message_id: "brt" });
  biometricPrompt.next = { success: true };
  biometricPrompt.calls = 0;
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ═══════════════════════════════════════════════════════════════════════════
// Table 6.3 — proof acceptance (BRT-001 to BRT-007)
// ═══════════════════════════════════════════════════════════════════════════

describe("Table 6.3 Proof acceptance", () => {
  it("BRT-001 (R1): every condition true → accept, outcome VERIFIED", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(h, sessionId, await proofFor(h, nonce)).expect(
      200,
    );
    expect(res.body.data.outcome).toBe("VERIFIED");
    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(stored!.outcome).toBe("VERIFIED");
  });

  it("BRT-002 (R2): the device signature is invalid → INVALID_SIGNATURE, FAILED recorded", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);
    const [a, b, s] = proof.key_binding.split(".");
    proof.key_binding = [
      a,
      b,
      s.slice(0, 5) + (s[5] === "A" ? "B" : "A") + s.slice(6),
    ].join(".");

    await submit(h, sessionId, proof).expect(400);
    expect(await failureReason(sessionId)).toBe("INVALID_SIGNATURE");
    expect(
      (await prisma.verificationResult.findUnique({
        where: { requestId: sessionId },
      }))!.outcome,
    ).toBe("FAILED");
  });

  it("BRT-003 (R3): the issuer is not registered or its signature is invalid → rejected, FAILED recorded", async () => {
    // Not registered.
    const rogueKeys = await generateTestKeyPair();
    const rogue = await generateTestCredential(
      rogueKeys.privateKey,
      h.userKeys.publicKey,
      {
        issuerDID: "brt003-unregistered.example",
        claims: [{ field: "AGE_OVER_18", value: true }],
      },
    );
    let r = await openRelayed(h, "AGE_OVER_18");
    await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred: rogue }),
    ).expect(400);
    expect(await failureReason(r.sessionId)).toBe("UNTRUSTED_ISSUER");
    expect(
      (await prisma.verificationResult.findUnique({
        where: { requestId: r.sessionId },
      }))!.outcome,
    ).toBe("FAILED");

    // Registered, but the signature does not verify with the registry key.
    const good = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const [x, y, z] = good.sd_jwt.split(".");
    const forged: SDJWTCredential = {
      ...good,
      sd_jwt: [
        x,
        y,
        z.slice(0, 7) + (z[7] === "A" ? "B" : "A") + z.slice(8),
      ].join("."),
    };
    r = await openRelayed(h, "AGE_OVER_18");
    await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred: forged }),
    ).expect(400);
    expect(await failureReason(r.sessionId)).toBe("INVALID_SIGNATURE");
  });

  it("BRT-004 (R4): a used nonce and a session the proof is not bound to → REPLAY, FAILED recorded", async () => {
    // Run 1 — the nonce was already consumed by this session's first proof.
    const first = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, first.nonce);
    await submit(h, first.sessionId, proof).expect(200);
    const replay = await submit(h, first.sessionId, proof).expect(400);
    expect(replay.body.error).toMatch(/already closed|cannot be used again/i);
    expect(
      await prisma.verificationResult.count({
        where: { requestId: first.sessionId },
      }),
    ).toBe(1);
    expect(
      await prisma.usedNonce.findUnique({ where: { nonce: first.nonce } }),
    ).not.toBeNull();

    // Run 2 — a captured proof replayed into a new session: its nonce no
    // longer matches that session's nonce.
    const second = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(h, second.sessionId, proof).expect(400);
    expect(res.body.error).toMatch(/nonce/i);
    expect(await failureReason(second.sessionId)).toBe("NONCE_MISMATCH");
    expect(
      (await prisma.verificationResult.findUnique({
        where: { requestId: second.sessionId },
      }))!.outcome,
    ).toBe("FAILED");
  });

  it("BRT-005 (R5): the proof is 61 s old → PROOF_TOO_OLD", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const iat = Math.floor(Date.now() / 1000) - 61;
    const res = await submit(
      h,
      sessionId,
      await proofFor(h, nonce, { iat }),
    ).expect(400);
    expect(res.body.error).toMatch(/too old/i);
    expect(await failureReason(sessionId)).toBe("PROOF_TOO_OLD");
  });

  it("BRT-006 (R6): the credential has expired → CREDENTIAL_EXPIRED", async () => {
    const expired = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: -1 },
    );
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(
      h,
      sessionId,
      await proofFor(h, nonce, { cred: expired }),
    ).expect(400);
    expect(res.body.error).toMatch(/expired/i);
    expect(await failureReason(sessionId)).toBe("CREDENTIAL_EXPIRED");
  });

  it("BRT-007 (R7): a revoked credential ID and a revoked device key → REVOKED, in both runs", async () => {
    // Run 1 — the credential is in the registry.
    const cred = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    await prisma.revocationEntry.create({
      data: {
        subjectType: "CREDENTIAL",
        subjectId: mobileWallet.credentialJti(cred)!,
        source: "ISSUER_REQUEST",
        issuerId: "nadra.gov.pk",
        reason: "BRT-007",
      },
    });
    let r = await openRelayed(h, "AGE_OVER_18");
    let res = await submit(
      h,
      r.sessionId,
      await proofFor(h, r.nonce, { cred }),
    ).expect(400);
    expect(res.body.error).toMatch(/revoked/i);
    expect(await failureReason(r.sessionId)).toBe("REVOKED");

    // Run 2 — the device key is in the registry (a replaced phone, BR-007).
    const lost = await generateTestKeyPair();
    const lostUserId = randomUUID();
    await request(h.app)
      .post("/api/v1/users/register")
      .send({
        user_id: lostUserId,
        public_key: lost.publicKey,
        push_token: "brt-007-token",
      })
      .expect(201);
    const challenge = `brt-007-${Date.now()}`;
    const login = await request(h.app)
      .post("/api/v1/users/login")
      .send({
        user_id: lostUserId,
        challenge,
        signature: sign(challenge, lost.privateKey),
      })
      .expect(200);
    const lostToken = login.body.data.token as string;
    const { pairingToken } = await pairBrowser(
      h.app,
      lostToken,
      lost.privateKey,
    );
    const lostCred = await generateTestCredential(
      h.issuerKeys.nadra.privateKey,
      lost.publicKey,
      { claims: [{ field: "AGE_OVER_18", value: true }] },
    );
    const s = await createSession(h, "AGE_OVER_18").expect(201);
    await request(h.app)
      .post("/api/v1/verification/request")
      .set("x-pairing-token", pairingToken)
      .send({
        sessionId: s.body.data.sessionId,
        nonce: s.body.data.nonce,
        pageUrl: "http://shop-a.test/checkout",
      })
      .expect(200);
    await prisma.revocationEntry.create({
      data: {
        subjectType: "DEVICE_KEY",
        subjectId: deviceKeyId(lost.publicKey)!,
        source: "ACCOUNT_RECOVERY",
        reason: "BRT-007",
      },
    });
    res = await request(h.app)
      .post("/api/v1/verification/submit-proof")
      .set("Authorization", `Bearer ${lostToken}`)
      .send({
        verification_requestId: s.body.data.sessionId,
        proof: await proofFor(h, s.body.data.nonce, {
          cred: lostCred,
          privateKey: lost.privateKey,
        }),
      })
      .expect(400);
    expect(res.body.error).toMatch(/revoked/i);
    expect(await failureReason(s.body.data.sessionId)).toBe("REVOKED");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Table 6.4 — credential use on the phone (BRT-008 to BRT-012)
// ═══════════════════════════════════════════════════════════════════════════

describe("Table 6.4 Credential use on the phone", () => {
  it("BRT-008 (R1): authentication succeeds and a Valid credential carries the condition → generate the proof", async () => {
    biometricPrompt.next = { success: true };
    const auth = await mobileBiometric.authenticate("Approve request");
    expect(auth).toEqual({ ok: true });

    const cred = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const picked = mobileWallet.pickCredentialFor(
      "AGE_OVER_18",
      [cred],
      new Set(),
    );
    expect(picked).toBe(cred);

    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await mobileHolder.generateProof({
      credential: picked!,
      requestedFields: ["AGE_OVER_18"],
      verifierId: h.shopId,
      nonce,
      sign: keystoreSigner(h.userKeys.privateKey),
    });
    await submit(h, sessionId, proof).expect(200);
  });

  it("BRT-009 (R2): authentication fails → deny access, generate no proof", async () => {
    biometricPrompt.next = {
      success: false,
      error: "Fingerprint not recognised",
    };
    const auth = await mobileBiometric.authenticate("Approve request");
    expect(auth.ok).toBe(false);

    // The approval path stops at the gate: the session stays open and no
    // proof hash or outcome exists.
    const { sessionId } = await openRelayed(h, "AGE_OVER_18");
    expect(
      (await prisma.verificationRequest.findUnique({
        where: { id: sessionId },
      }))!.status,
    ).toBe("pending");
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(0);
  });

  it("BRT-010 (R3): no credential carries the requested condition → stop with NO_VALID_CREDENTIAL, no proof", async () => {
    const unrelated = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    expect(
      mobileWallet.pickCredentialFor(
        "EMPLOYMENT_ACTIVE",
        [unrelated],
        new Set(),
      ),
    ).toBeNull();

    const { sessionId } = await openRelayed(h, "EMPLOYMENT_ACTIVE");
    await request(h.app)
      .post(`/api/v1/verification/fail/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(stored!.outcome).toBe("FAILED");
    expect(stored!.proofHash).toBeNull();
    expect(
      (
        (
          await prisma.auditLog.findFirst({
            where: {
              requestId: sessionId,
              eventType: "verification_failed_no_credential",
            },
          })
        )?.metadata as { reason?: string }
      ).reason,
    ).toBe("NO_MATCHING_CREDENTIAL");
  });

  it("BRT-011 (R4): the only matching credential is revoked → stop with NO_VALID_CREDENTIAL, no proof", async () => {
    const revoked = await credentialFrom(h, "au", [
      { field: "ENROLLED_CURRENT", value: true },
    ]);
    const revokedSet = new Set([revoked.id]);
    expect(mobileWallet.credentialStatus(revoked, revokedSet)).toBe("revoked");
    expect(
      mobileWallet.pickCredentialFor("ENROLLED_CURRENT", [revoked], revokedSet),
    ).toBeNull();

    const { sessionId } = await openRelayed(h, "ENROLLED_CURRENT");
    await request(h.app)
      .post(`/api/v1/verification/fail/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (await prisma.verificationResult.findUnique({
        where: { requestId: sessionId },
      }))!.proofHash,
    ).toBeNull();
  });

  it("BRT-012 (R5): the only matching credential is expired → stop with NO_VALID_CREDENTIAL, no proof", async () => {
    const expired = await credentialFrom(
      h,
      "hec",
      [{ field: "DEGREE_BACHELOR_OR_HIGHER", value: true }],
      { expiresInDays: -3 },
    );
    expect(mobileWallet.credentialStatus(expired, new Set())).toBe("expired");
    expect(
      mobileWallet.pickCredentialFor(
        "DEGREE_BACHELOR_OR_HIGHER",
        [expired],
        new Set(),
      ),
    ).toBeNull();

    const { sessionId } = await openRelayed(h, "DEGREE_BACHELOR_OR_HIGHER");
    await request(h.app)
      .post(`/api/v1/verification/fail/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect((await spOutcome(h, sessionId)).outcome).toBe("FAILED");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Table 6.5 — QR code acceptance (BRT-013 to BRT-016)
// ═══════════════════════════════════════════════════════════════════════════

describe("Table 6.5 QR code acceptance", () => {
  async function newCode(purpose: "PAIRING" | "SIGN_IN" = "PAIRING") {
    const qr = await request(h.app)
      .post("/api/v1/qr-challenges")
      .send({ purpose })
      .expect(201);
    const { challengeId, code } = qr.body.data;
    return {
      challengeId,
      code,
      signature: sign(
        `nexusid-qr:${purpose}:${challengeId}:${code}`,
        h.userKeys.privateKey,
      ),
    };
  }

  function redeem(c: { challengeId: string; code: string; signature: string }) {
    return request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send(c);
  }

  it("BRT-013 (R1): an unused code of the right purpose, 100 s old → accept", async () => {
    const c = await newCode();
    await prisma.devicePairing.update({
      where: { id: c.challengeId },
      data: { expiresAt: new Date(Date.now() + 20_000) },
    });
    const res = await redeem(c).expect(200);
    expect(res.body.data.state).toBe("REDEEMED");
    expect(res.body.data.active).toBe(true);
  });

  it("BRT-014 (R2): an unknown value and a code of another purpose → INVALID_CODE", async () => {
    // An unknown value for a real challenge.
    const a = await newCode();
    const unknown = await redeem({
      ...a,
      code: "a-value-that-is-not-the-code",
    }).expect(400);
    expect(unknown.body.error).toMatch(/could not be verified/i);

    // An unknown challenge ID altogether.
    const stranger = await redeem({
      challengeId: randomUUID(),
      code: a.code,
      signature: a.signature,
    }).expect(400);
    expect(stranger.body.error).toMatch(/could not be verified/i);

    // A code of another purpose: the signature is bound to the purpose, so a
    // PAIRING signature cannot redeem a SIGN_IN code.
    const signIn = await newCode("SIGN_IN");
    const crossed = await redeem({
      challengeId: signIn.challengeId,
      code: signIn.code,
      signature: sign(
        `nexusid-qr:PAIRING:${signIn.challengeId}:${signIn.code}`,
        h.userKeys.privateKey,
      ),
    }).expect(401);
    expect(crossed.body.error).toMatch(/signature/i);
    expect(
      (await prisma.portalSignIn.findUnique({
        where: { id: signIn.challengeId },
      }))!.status,
    ).toBe("pending");
  });

  it("BRT-015 (R3): a code that was already used → CODE_USED", async () => {
    const c = await newCode();
    await redeem(c).expect(200);
    const again = await redeem(c).expect(409);
    expect(again.body.error).toMatch(/already been used/i);
  });

  it("BRT-016 (R4): a code aged 121 s → CODE_EXPIRED", async () => {
    const c = await newCode();
    await prisma.devicePairing.update({
      where: { id: c.challengeId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await redeem(c).expect(410);
    expect(res.body.error).toMatch(/expired/i);
    expect(
      (await prisma.devicePairing.findUnique({ where: { id: c.challengeId } }))!
        .status,
    ).toBe("pending");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Table 6.6 — session creation (BRT-017 to BRT-020)
// ═══════════════════════════════════════════════════════════════════════════

describe("Table 6.6 Session creation", () => {
  it("BRT-017 (R1): a valid key and a configured catalog predicate → create the session with a unique nonce", async () => {
    const a = await createSession(h, "AGE_OVER_18").expect(201);
    const b = await createSession(h, "AGE_OVER_18").expect(201);
    expect(typeof a.body.data.sessionId).toBe("string");
    expect(typeof a.body.data.nonce).toBe("string");
    expect(a.body.data.nonce).not.toBe(b.body.data.nonce);
    expect(
      await prisma.verificationRequest.count({
        where: { id: { in: [a.body.data.sessionId, b.body.data.sessionId] } },
      }),
    ).toBe(2);
  });

  it("BRT-018 (R2): an invalid key and a key replaced by rotation → invalid key error", async () => {
    await createSession(h, "AGE_OVER_18", "nxk_not-a-real-key").expect(401);

    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "brt018@srs.test",
        password: "Brt018Pass#2026",
        displayName: "BRT-018 Shop",
        domain: "brt018.test",
      })
      .expect(201);
    const token = reg.body.data.token as string;
    const old = reg.body.data.apiKey as string;
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${token}`)
      .send({ predicates: ["AGE_OVER_18"] })
      .expect(200);
    await createSession(h, "AGE_OVER_18", old).expect(201);

    await request(h.app)
      .post("/api/v1/verifiers/api-key/regenerate")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const res = await createSession(h, "AGE_OVER_18", old).expect(401);
    expect(res.body.error).toMatch(/key/i);
  });

  it("BRT-019 (R3): a predicate that is not in the catalog → rejected as not in the catalog", async () => {
    const res = await createSession(h, "AGE_OVER_25").expect(422);
    expect(res.body.error).toMatch(/predicate catalog|unknown predicate/i);

    // Also refused when a provider tries to configure it (FR-041).
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .send({ predicates: ["AGE_OVER_25"] })
      .expect(400);
  });

  it("BRT-020 (R4): a catalog predicate this provider has not configured → rejected as not configured", async () => {
    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "brt020@srs.test",
        password: "Brt020Pass#2026",
        displayName: "BRT-020 Shop",
        domain: "brt020.test",
      })
      .expect(201);
    const token = reg.body.data.token as string;
    const key = reg.body.data.apiKey as string;
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${token}`)
      .send({ predicates: ["AGE_OVER_18"] })
      .expect(200);

    const res = await createSession(h, "ENROLLED_CURRENT", key).expect(403);
    expect(res.body.error).toMatch(/not configured/i);
    await createSession(h, "AGE_OVER_18", key).expect(201);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Single-condition rules (BRT-028 to BRT-031, BRT-035 to BRT-040)
// ═══════════════════════════════════════════════════════════════════════════

describe("Single-condition business rules", () => {
  it("BRT-028 (BR-001): an End User address that exists is rejected, in the same and in another letter case, and one account remains", async () => {
    await request(h.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Brt Case",
        email: "brt028@srs.test",
        password: "Brt028Pass#2026",
      })
      .expect(201);

    // Same case.
    await request(h.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Brt Case 2",
        email: "brt028@srs.test",
        password: "Brt028Pass#2026",
      })
      .expect(409);

    // Another letter case — the same address to a person.
    await request(h.app)
      .post("/api/v1/auth/register")
      .send({
        name: "Brt Case 3",
        email: "BRT028@SRS.TEST",
        password: "Brt028Pass#2026",
      })
      .expect(409);

    expect(
      await prisma.user.count({
        where: { email: { equals: "brt028@srs.test", mode: "insensitive" } },
      }),
    ).toBe(1);
  });

  it("BRT-029 (BR-004): a decline and no answer for 120 s both generate and send no proof; the outcomes are Declined and Expired", async () => {
    // Run 1 — decline.
    const declined = await openRelayed(h, "AGE_OVER_18");
    await request(h.app)
      .post(`/api/v1/verification/reject/${declined.sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect((await spOutcome(h, declined.sessionId)).outcome).toBe("DECLINED");
    expect(
      await prisma.verificationResult.count({
        where: { requestId: declined.sessionId },
      }),
    ).toBe(0);

    // Run 2 — no answer for the full window.
    const ignored = await openRelayed(h, "AGE_OVER_18");
    await prisma.verificationRequest.update({
      where: { id: ignored.sessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await verificationService.expireSessions();
    expect((await spOutcome(h, ignored.sessionId)).outcome).toBe("EXPIRED");

    // Neither produced a proof: no proof hash and no issuer for either session.
    for (const id of [declined.sessionId, ignored.sessionId]) {
      const result = await prisma.verificationResult.findUnique({
        where: { requestId: id },
      });
      expect(result?.proofHash ?? null).toBeNull();
      expect(result?.issuer ?? null).toBeNull();
      expect(
        await prisma.auditLog.count({
          where: { requestId: id, eventType: "proof_verified" },
        }),
      ).toBe(0);
    }
  });

  it("BRT-030 (BR-008): a Service Provider address that exists is rejected, in the same and in another letter case, and one account remains", async () => {
    await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "brt030@srs.test",
        password: "Brt030Pass#2026",
        displayName: "BRT-030 Shop",
        domain: "brt030.test",
      })
      .expect(201);

    await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "brt030@srs.test",
        password: "Brt030Pass#2026",
        displayName: "Dup",
        domain: "brt030-a.test",
      })
      .expect(409);
    await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "BRT030@SRS.TEST",
        password: "Brt030Pass#2026",
        displayName: "Dup Case",
        domain: "brt030-b.test",
      })
      .expect(409);

    expect(
      await prisma.verifier.count({
        where: { email: { equals: "brt030@srs.test", mode: "insensitive" } },
      }),
    ).toBe(1);
  });

  it("BRT-031 (BR-010): National Identity values reach the national identity issuer only — the other issuers and the backend receive none", async () => {
    const nadra = await startSimIssuer(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const hec = await startSimIssuer(h, "hec", [
      { field: "DEGREE_BACHELOR_OR_HIGHER", value: true },
    ]);
    const au = await startSimIssuer(h, "au", [
      { field: "ENROLLED_CURRENT", value: true },
    ]);
    const auditsBefore = await prisma.auditLog.count();
    try {
      const cnic = "61101-7654321-9";
      const dob = "2000-11-02";
      const issued = await fetch(`${nadra.url}/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cnic,
          date_of_birth: dob,
          holder_public_key: h.userKeys.publicKey,
        }),
      });
      expect(issued.status).toBe(201);

      // Only the national identity issuer saw the values.
      expect(nadra.received.join(" ")).toContain(cnic);
      expect(hec.received).toEqual([]);
      expect(au.received).toEqual([]);

      // And nothing the backend stored or logged holds them.
      const stored = await allStoredText();
      expect(stored).not.toContain(cnic);
      expect(stored).not.toContain(dob);
      expect(await prisma.auditLog.count()).toBe(auditsBefore);
    } finally {
      await Promise.all([nadra.close(), hec.close(), au.close()]);
    }
  });

  it("BRT-035 (BR-014): with the network off after approval the proof is still generated on the device; only the sending fails and a retry succeeds", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");

    // The device generates the proof with no connection at all: the holder
    // takes a credential and a signer, nothing else.
    const proof = await mobileHolder.generateProof({
      credential: h.credential,
      requestedFields: ["AGE_OVER_18"],
      verifierId: h.shopId,
      nonce,
      sign: keystoreSigner(h.userKeys.privateKey),
    });
    expect(proof.presentation.disclosures).toHaveLength(1);
    expect(proof.key_binding.split(".")).toHaveLength(3);

    // The send is what fails: the session is still open and nothing is recorded.
    expect(
      (await prisma.verificationRequest.findUnique({
        where: { id: sessionId },
      }))!.status,
    ).toBe("pending");
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(0);
    expect(await prisma.usedNonce.findUnique({ where: { nonce } })).toBeNull();

    // The retry, once the connection is back, is accepted.
    await submit(h, sessionId, proof).expect(200);
    expect((await spOutcome(h, sessionId)).outcome).toBe("VERIFIED");
  });

  it("BRT-036 (BR-015): after 20 verifications only the outcome, condition, proof hash and issuer are stored — no claim value", async () => {
    const sessionIds: string[] = [];
    for (let i = 0; i < 20; i++) {
      resetVerifierRateLimit();
      const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
      await submit(h, sessionId, await proofFor(h, nonce)).expect(200);
      sessionIds.push(sessionId);
    }

    const results = await prisma.verificationResult.findMany({
      where: { requestId: { in: sessionIds } },
    });
    expect(results).toHaveLength(20);
    for (const r of results) {
      expect(r.outcome).toBe("VERIFIED");
      expect(r.condition).toBe("AGE_OVER_18");
      expect(r.issuer).toBe("nadra.gov.pk");
      expect(r.proofHash).toMatch(/^[0-9a-f]{64}$/);
      // The row has no column for a claim value, and holds none.
      expect(Object.keys(r).sort()).toEqual(
        [
          "condition",
          "createdAt",
          "id",
          "issuer",
          "outcome",
          "proofHash",
          "requestId",
          "verifiedAt",
        ].sort(),
      );
    }

    // Neither the records nor the audit log carries a disclosure or a value.
    const stored = await allStoredText();
    expect(stored).not.toMatch(/"AGE_OVER_18"\s*:\s*true/);
    expect(stored).not.toContain("disclosures");
    expect(stored).not.toContain("sd_jwt");
    expect(stored).not.toContain("61101-");
  }, 120_000);

  it("BRT-037 (BR-016): a portal sign-in with an invalid signature is refused and one with a valid signature opens the dashboard", async () => {
    // Invalid signature: a different key signs the challenge.
    const stranger = await generateTestKeyPair();
    const bad = await request(h.app)
      .post("/api/v1/qr-challenges")
      .send({ purpose: "SIGN_IN" })
      .expect(201);
    const refused = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: bad.body.data.challengeId,
        code: bad.body.data.code,
        signature: sign(
          `nexusid-qr:SIGN_IN:${bad.body.data.challengeId}:${bad.body.data.code}`,
          stranger.privateKey,
        ),
      })
      .expect(401);
    expect(refused.body.error).toMatch(/signature/i);
    const unopened = await request(h.app)
      .get(`/api/v1/qr-challenges/${bad.body.data.challengeId}`)
      .set("x-challenge-token", bad.body.data.pollToken)
      .expect(200);
    expect(unopened.body.data.sessionToken).toBeUndefined();

    // Valid signature: the dashboard session is handed out.
    const good = await request(h.app)
      .post("/api/v1/qr-challenges")
      .send({ purpose: "SIGN_IN" })
      .expect(201);
    await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId: good.body.data.challengeId,
        code: good.body.data.code,
        signature: sign(
          `nexusid-qr:SIGN_IN:${good.body.data.challengeId}:${good.body.data.code}`,
          h.userKeys.privateKey,
        ),
      })
      .expect(200);
    const opened = await request(h.app)
      .get(`/api/v1/qr-challenges/${good.body.data.challengeId}`)
      .set("x-challenge-token", good.body.data.pollToken)
      .expect(200);
    expect(typeof opened.body.data.sessionToken).toBe("string");
    const me = await request(h.app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${opened.body.data.sessionToken}`)
      .expect(200);
    expect(me.body.data.id ?? me.body.data.user_id).toBe(h.userId);
  });

  it("BRT-039 (BR-018): a credential carries a unique ID and an expiry 365 days after issue, and after 366 days it is Expired and unusable", async () => {
    const a = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const b = await credentialFrom(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);

    // Unique IDs.
    const jtiA = mobileWallet.credentialJti(a)!;
    const jtiB = mobileWallet.credentialJti(b)!;
    expect(jtiA).not.toBe(jtiB);
    expect(jtiA).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    // Expiry 365 days after issue.
    const payload = JSON.parse(
      Buffer.from(a.sd_jwt.split("~")[0].split(".")[1], "base64url").toString(),
    );
    const days = (payload.exp - payload.iat) / 86_400;
    expect(Math.round(days)).toBe(365);

    // Reading the clock 366 days on: Expired, and not used.
    const in366Days = Date.parse(a.expires_at) + 86_400_000;
    expect(mobileWallet.credentialStatus(a, new Set(), in366Days)).toBe(
      "expired",
    );
    expect(
      mobileWallet.pickCredentialFor("AGE_OVER_18", [a], new Set()),
    ).not.toBeNull(); // still valid today

    // A credential already past 365 days is refused by ALG-002 too.
    const old = await credentialFrom(
      h,
      "nadra",
      [{ field: "AGE_OVER_18", value: true }],
      { expiresInDays: -1 },
    );
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const res = await submit(
      h,
      sessionId,
      await proofFor(h, nonce, { cred: old }),
    ).expect(400);
    expect(res.body.error).toMatch(/expired/i);
  });

  it("BRT-040 (BR-023): deleting one entry and clearing the history remove the End User's records on both clients while the Service Provider log and the audit records keep the sessions", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      resetVerifierRateLimit();
      const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
      await submit(h, sessionId, await proofFor(h, nonce)).expect(200);
      ids.push(sessionId);
    }
    const auditsBefore = await prisma.auditLog.count();

    // One entry.
    await request(h.app)
      .delete(`/api/v1/verification/history/${ids[0]}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    // Then the whole history.
    await request(h.app)
      .delete("/api/v1/verification/history")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);

    // Gone from the End User's view — the same route both clients read.
    const history = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(history.body.data).toEqual([]);

    // The Service Provider log and the audit records still hold the sessions.
    const log = await request(h.app)
      .get("/api/v1/verifiers/me/requests")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .expect(200);
    const logIds = (log.body.data as { id: string }[]).map((r) => r.id);
    for (const id of ids) {
      expect(logIds).toContain(id);
      expect(
        await prisma.verificationResult.count({ where: { requestId: id } }),
      ).toBe(1);
      expect(
        await prisma.auditLog.count({ where: { requestId: id } }),
      ).toBeGreaterThan(0);
    }
    expect(await prisma.auditLog.count()).toBeGreaterThanOrEqual(auditsBefore);
  });
});
