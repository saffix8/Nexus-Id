/**
 * revocation-registry.test.ts
 *
 * The revocation registry slice (ADR-006), with real crypto:
 *   FR-017 issuer revocation — API-041, ALG-008, SEC-009, BR-019
 *   FR-013 invalidation on attribute update — API-016, BR-006
 *   FR-018 revoked status and notification — API-015, NFR-020
 *   ALG-002 rejects a revoked credential or device key with REVOKED (NFR-013)
 *
 * SRS cases: UT-030..UT-033, BRT-021..BRT-024, FT-018, FT-022, FT-023,
 * IT-010, IT-011, and UT-013 for the device-key path.
 */

import { jest } from "@jest/globals";

type SendResult = { success: boolean; message_id?: string; error?: string };

const sendVerificationRequest =
  jest.fn<(args: unknown) => Promise<SendResult>>();
const sendCredentialRevoked =
  jest.fn<
    (args: {
      push_token: string;
      credential_id: string;
      credential_name: string;
    }) => Promise<SendResult>
  >();

jest.unstable_mockModule("../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest,
    sendCredentialRevoked,
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../index.js");
const { revocationService, RevocationError } =
  await import("../services/revocation.service.js");

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { createHash, createSign, randomUUID } from "crypto";
import {
  generateTestKeyPair,
  generateTestCredential,
  generateTestProof,
  type TestKeyPair,
} from "./helpers.js";
import type { SDJWTCredential } from "@nexusid/types";

const prisma = new PrismaClient();

const NADRA = "nadra.gov.pk";
const HEC = "hec.gov.pk";
const INACTIVE = "inactive-issuer.test";
const SHOP_API_KEY = "revocation-test-shop-key";

let app: ReturnType<typeof createApp>;
let nadraKeys: TestKeyPair;
let hecKeys: TestKeyPair;
let inactiveKeys: TestKeyPair;
let userKeys: TestKeyPair;
let otherUserKeys: TestKeyPair;
let shopId: string;
let userId: string;
let deviceToken: string;
let otherDeviceToken: string;
let pairingToken: string;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sign(data: string | Buffer, privateKeyPem: string): string {
  const signer = createSign("SHA256");
  signer.update(data);
  return signer.sign(privateKeyPem, "base64");
}

function jtiOf(cred: SDJWTCredential): string {
  return JSON.parse(
    Buffer.from(cred.sd_jwt.split("~")[0].split(".")[1], "base64url").toString(
      "utf8",
    ),
  ).jti as string;
}

/** A NADRA credential for the test user, registered as issuance does (FR-007). */
async function issueCredential(
  owner: { userId: string; publicKey: string } = {
    userId,
    publicKey: userKeys.publicKey,
  },
): Promise<{ cred: SDJWTCredential; jti: string }> {
  const cred = await generateTestCredential(
    nadraKeys.privateKey,
    owner.publicKey,
  );
  const jti = jtiOf(cred);
  await prisma.credential.create({
    data: {
      userId: owner.userId,
      issuerCredentialId: cred.id,
      credentialJti: jti,
      issuerDid: NADRA,
      issuerName: "NADRA Pakistan",
      credentialType: "identity",
      metadata: {},
      issuedAt: new Date(cred.issued_at),
      expiresAt: new Date(cred.expires_at),
    },
  });
  return { cred, jti };
}

function revocationBody(issuerCode: string, credentialId: string): string {
  return JSON.stringify({
    issuer_code: issuerCode,
    credential_id: credentialId,
  });
}

/** API-041 — an issuer POSTs a revocation signed over the raw body. */
function postRevocation(raw: string, signature?: string) {
  const req = request(app)
    .post("/api/v1/revocations")
    .set("Content-Type", "application/json");
  if (signature !== undefined) req.set("X-Issuer-Signature", signature);
  return req.send(raw);
}

function entriesFor(subjectId: string) {
  return prisma.revocationEntry.findMany({ where: { subjectId } });
}

function rejectionAudits(credentialId: string) {
  return prisma.auditLog.findMany({
    where: {
      eventType: "revocation_rejected",
      metadata: { path: ["credential_id"], equals: credentialId },
    },
  });
}

/** API-030 + API-032 — a session the paired extension relayed to the device. */
async function openRelayed(): Promise<{ sessionId: string; nonce: string }> {
  const s = await request(app)
    .post("/api/v1/verification/sessions")
    .set("x-api-key", SHOP_API_KEY)
    .send({ predicate: "AGE_OVER_18" })
    .expect(201);
  const { sessionId, nonce } = s.body.data;
  await request(app)
    .post("/api/v1/verification/request")
    .set("x-pairing-token", pairingToken)
    .send({ sessionId, nonce, pageUrl: "http://shop-a.localhost/checkout" })
    .expect(200);
  return { sessionId, nonce };
}

/** API-035 — the device answers a fresh session with a proof from `cred`. */
async function presentProof(cred: SDJWTCredential) {
  const { sessionId, nonce } = await openRelayed();
  const proof = await generateTestProof(cred, userKeys.privateKey, {
    requestedFields: ["AGE_OVER_18"],
    verifierId: shopId,
    nonce,
  });
  const res = await request(app)
    .post("/api/v1/verification/submit-proof")
    .set("Authorization", `Bearer ${deviceToken}`)
    .send({ verification_requestId: sessionId, proof });
  return { res, sessionId };
}

async function registerDevice(keys: TestKeyPair, pushToken: string) {
  const id = randomUUID();
  await request(app)
    .post("/api/v1/users/register")
    .send({ user_id: id, public_key: keys.publicKey, push_token: pushToken })
    .expect(201);
  const challenge = "rev-challenge-" + randomUUID();
  const login = await request(app)
    .post("/api/v1/users/login")
    .send({
      user_id: id,
      challenge,
      signature: sign(challenge, keys.privateKey),
    })
    .expect(200);
  return { id, token: login.body.data.token as string };
}

// ─── Setup ────────────────────────────────────────────────────────────────────

beforeAll(async () => {
  [nadraKeys, hecKeys, inactiveKeys, userKeys, otherUserKeys] =
    await Promise.all([
      generateTestKeyPair(),
      generateTestKeyPair(),
      generateTestKeyPair(),
      generateTestKeyPair(),
      generateTestKeyPair(),
    ]);
  app = createApp();

  // revocation_entries is append-only, so it is never wiped: every test uses
  // freshly generated credential IDs and keys instead.
  await prisma.$transaction([
    prisma.usedNonce.deleteMany(),
    prisma.verificationResult.deleteMany(),
    prisma.verificationRequest.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.fraudFlag.deleteMany(),
    prisma.credential.deleteMany(),
    prisma.devicePairing.deleteMany(),
    prisma.portalSignIn.deleteMany(),
    prisma.user.deleteMany(),
    prisma.verifier.deleteMany(),
    prisma.issuerRegistry.deleteMany(),
  ]);

  await prisma.issuerRegistry.createMany({
    data: [
      {
        issuerId: NADRA,
        name: "NADRA Pakistan",
        category: "identity",
        jwksUrl: "http://localhost:4001/.well-known/jwks.json",
        publicKey: nadraKeys.publicKey,
      },
      {
        issuerId: HEC,
        name: "Higher Education Commission",
        category: "education",
        jwksUrl: "http://localhost:4002/.well-known/jwks.json",
        publicKey: hecKeys.publicKey,
      },
      {
        issuerId: INACTIVE,
        name: "Inactive issuer",
        category: "identity",
        jwksUrl: "http://localhost:4999/.well-known/jwks.json",
        publicKey: inactiveKeys.publicKey,
        active: false,
      },
    ],
  });

  // Shop A: portal registration, AGE_OVER_18 configured, known API key.
  const reg = await request(app)
    .post("/api/v1/verifiers/register")
    .send({
      email: "shop@revocation.test",
      password: "ShopPass#2026",
      displayName: "Shop A",
      domain: "shop-revocation.test",
    })
    .expect(201);
  shopId = reg.body.data.verifier.id;
  await request(app)
    .put("/api/v1/verifiers/requirements")
    .set("Authorization", `Bearer ${reg.body.data.token}`)
    .send({ predicates: ["AGE_OVER_18"] })
    .expect(200);
  await prisma.verifier.update({
    where: { id: shopId },
    data: {
      apiKey: createHash("sha256").update(SHOP_API_KEY, "utf8").digest("hex"),
    },
  });

  // End User with a paired extension, and a second End User.
  const user = await registerDevice(userKeys, "rev-fcm-token");
  userId = user.id;
  deviceToken = user.token;
  const other = await registerDevice(otherUserKeys, "rev-other-fcm-token");
  otherDeviceToken = other.token;

  const qr = await request(app)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "PAIRING" })
    .expect(201);
  const { challengeId, code } = qr.body.data;
  pairingToken = qr.body.data.pairingToken;
  await request(app)
    .post("/api/v1/qr-challenges/redeem")
    .set("Authorization", `Bearer ${deviceToken}`)
    .send({
      challengeId,
      code,
      signature: sign(
        `nexusid-qr:PAIRING:${challengeId}:${code}`,
        userKeys.privateKey,
      ),
    })
    .expect(200);
});

beforeEach(() => {
  sendVerificationRequest.mockReset();
  sendVerificationRequest.mockResolvedValue({ success: true, message_id: "m" });
  sendCredentialRevoked.mockReset();
  sendCredentialRevoked.mockResolvedValue({ success: true, message_id: "r" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ─── ALG-008 unit cases ───────────────────────────────────────────────────────

describe("ALG-008 AcceptIssuerRevocation", () => {
  it("UT-030 accepts a valid issuer revocation, adds an ISSUER_REQUEST entry and notifies the device", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(NADRA, jti);

    const result = await revocationService.acceptIssuerRevocation({
      rawBody: Buffer.from(raw),
      signature: sign(raw, nadraKeys.privateKey),
      body: { issuer_code: NADRA, credential_id: jti },
    });

    expect(result).toEqual({ credential_id: jti, status: "REVOKED" });
    const entries = await entriesFor(jti);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      subjectType: "CREDENTIAL",
      source: "ISSUER_REQUEST",
      issuerId: NADRA,
      reason: "ISSUER_REVOKED",
    });
    expect(sendCredentialRevoked).toHaveBeenCalledTimes(1);
    expect(sendCredentialRevoked).toHaveBeenCalledWith({
      push_token: "rev-fcm-token",
      credential_id: jti,
      credential_name: "NADRA Pakistan identity credential",
      revoked_at: entries[0].createdAt.toISOString(),
    });
  });

  it("UT-031 rejects an invalid signature and an unknown issuer; both are audited and add nothing", async () => {
    const { jti } = await issueCredential();

    const raw = revocationBody(NADRA, jti);
    await expect(
      revocationService.acceptIssuerRevocation({
        rawBody: Buffer.from(raw),
        signature: sign(raw, hecKeys.privateKey), // another key
        body: { issuer_code: NADRA, credential_id: jti },
      }),
    ).rejects.toMatchObject({ code: "INVALID_SIGNATURE", statusCode: 401 });

    const rawUnknown = revocationBody("unknown-issuer.test", jti);
    await expect(
      revocationService.acceptIssuerRevocation({
        rawBody: Buffer.from(rawUnknown),
        signature: sign(rawUnknown, nadraKeys.privateKey),
        body: { issuer_code: "unknown-issuer.test", credential_id: jti },
      }),
    ).rejects.toBeInstanceOf(RevocationError);

    const audits = await rejectionAudits(jti);
    expect(
      audits.map((a) => (a.metadata as { code: string }).code).sort(),
    ).toEqual(["INVALID_SIGNATURE", "UNKNOWN_ISSUER"]);
    expect(await entriesFor(jti)).toHaveLength(0);
    expect(sendCredentialRevoked).not.toHaveBeenCalled();
  });

  it("UT-032 rejects a validly signed revocation from an issuer that did not sign the credential", async () => {
    const { jti } = await issueCredential(); // signed by NADRA
    const raw = revocationBody(HEC, jti);

    await expect(
      revocationService.acceptIssuerRevocation({
        rawBody: Buffer.from(raw),
        signature: sign(raw, hecKeys.privateKey),
        body: { issuer_code: HEC, credential_id: jti },
      }),
    ).rejects.toMatchObject({ code: "NOT_ISSUED_BY_SENDER", statusCode: 403 });

    expect(await entriesFor(jti)).toHaveLength(0);
  });

  it("UT-033 accepts a repeated request twice, keeps one entry and sends one notice", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(NADRA, jti);
    const req = {
      rawBody: Buffer.from(raw),
      signature: sign(raw, nadraKeys.privateKey),
      body: { issuer_code: NADRA, credential_id: jti },
    };

    const first = await revocationService.acceptIssuerRevocation(req);
    const second = await revocationService.acceptIssuerRevocation(req);

    expect(first.status).toBe("REVOKED");
    expect(second.status).toBe("REVOKED");
    expect(await entriesFor(jti)).toHaveLength(1);
    expect(sendCredentialRevoked).toHaveBeenCalledTimes(1);
  });
});

// ─── Table 6.7 decision table over API-041 ────────────────────────────────────

describe("API-041 POST /api/v1/revocations — Table 6.7", () => {
  it("BRT-021 R1: a registered issuer's valid request for its own credential adds the ID", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(NADRA, jti);

    const res = await postRevocation(
      raw,
      sign(raw, nadraKeys.privateKey),
    ).expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({ credential_id: jti, status: "REVOKED" });
    expect(typeof res.body.timestamp).toBe("string");
    expect(await entriesFor(jti)).toHaveLength(1);
  });

  it("BRT-022 R2: an unregistered or inactive issuer is rejected with UNKNOWN_ISSUER and audited", async () => {
    const { jti } = await issueCredential();

    const rawUnknown = revocationBody("not-registered.test", jti);
    const r1 = await postRevocation(
      rawUnknown,
      sign(rawUnknown, nadraKeys.privateKey),
    ).expect(401);
    expect(r1.body.details.code).toBe("UNKNOWN_ISSUER");

    const rawInactive = revocationBody(INACTIVE, jti);
    const r2 = await postRevocation(
      rawInactive,
      sign(rawInactive, inactiveKeys.privateKey),
    ).expect(401);
    expect(r2.body.details.code).toBe("UNKNOWN_ISSUER");

    expect(await rejectionAudits(jti)).toHaveLength(2);
    expect(await entriesFor(jti)).toHaveLength(0);
  });

  it("BRT-023 R3: a bad or missing signature is rejected with INVALID_SIGNATURE and audited", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(NADRA, jti);

    const bad = await postRevocation(raw, sign(raw, hecKeys.privateKey)).expect(
      401,
    );
    expect(bad.body.details.code).toBe("INVALID_SIGNATURE");
    // The signature covers the exact bytes: a re-serialised body fails.
    const tampered = await postRevocation(
      raw.replace("{", "{ "),
      sign(raw, nadraKeys.privateKey),
    ).expect(401);
    expect(tampered.body.details.code).toBe("INVALID_SIGNATURE");
    const missing = await postRevocation(raw).expect(401);
    expect(missing.body.details.code).toBe("INVALID_SIGNATURE");

    expect(await rejectionAudits(jti)).toHaveLength(3);
    expect(await entriesFor(jti)).toHaveLength(0);
  });

  it("BRT-024 R4: an issuer that did not sign the credential is rejected with NOT_ISSUED_BY_SENDER and audited", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(HEC, jti);

    const res = await postRevocation(raw, sign(raw, hecKeys.privateKey)).expect(
      403,
    );
    expect(res.body.details.code).toBe("NOT_ISSUED_BY_SENDER");

    const audits = await rejectionAudits(jti);
    expect(audits).toHaveLength(1);
    expect(audits[0].metadata).toEqual({
      code: "NOT_ISSUED_BY_SENDER",
      issuer_code: HEC,
      credential_id: jti,
    });
    expect(await entriesFor(jti)).toHaveLength(0);
  });

  it("rejects a malformed body with 422 before any lookup", async () => {
    const raw = JSON.stringify({
      issuer_code: NADRA,
      credential_id: "not-a-uuid",
    });
    const res = await postRevocation(
      raw,
      sign(raw, nadraKeys.privateKey),
    ).expect(422);
    expect(res.body.success).toBe(false);
  });
});

// ─── Functional cases ─────────────────────────────────────────────────────────

describe("FT-022 Process an issuer revocation request (FR-017, BR-019)", () => {
  it("adds a valid request, rejects and logs the others, and can never be reversed", async () => {
    const { jti } = await issueCredential();
    const raw = revocationBody(NADRA, jti);

    await postRevocation(raw, sign(raw, hecKeys.privateKey)).expect(401);
    const rawHec = revocationBody(HEC, jti);
    await postRevocation(rawHec, sign(rawHec, hecKeys.privateKey)).expect(403);
    expect(await entriesFor(jti)).toHaveLength(0);
    expect(await rejectionAudits(jti)).toHaveLength(2);

    await postRevocation(raw, sign(raw, nadraKeys.privateKey)).expect(200);
    const [entry] = await entriesFor(jti);
    expect(entry).toBeDefined();

    // No code path can reinstate it: the database refuses UPDATE, DELETE and TRUNCATE.
    await expect(
      prisma.revocationEntry.delete({ where: { id: entry.id } }),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.revocationEntry.update({
        where: { id: entry.id },
        data: { reason: "REINSTATED" },
      }),
    ).rejects.toThrow(/append-only/);
    await expect(
      prisma.$executeRawUnsafe('TRUNCATE "revocation_entries"'),
    ).rejects.toThrow(/append-only/);

    const [after] = await entriesFor(jti);
    expect(after).toEqual(entry);
  });

  it("refuses a row whose source does not match its subject (CST-004)", async () => {
    await expect(
      prisma.revocationEntry.create({
        data: {
          subjectType: "CREDENTIAL",
          subjectId: randomUUID(),
          source: "ISSUER_REQUEST",
          issuerId: null,
          reason: "ISSUER_REVOKED",
        },
      }),
    ).rejects.toThrow();
  });
});

describe("FT-018 Invalidate a credential on an attribute update (FR-013, BR-006)", () => {
  it("revokes the old credential, lists it as Revoked and refuses any proof from it", async () => {
    const { cred, jti } = await issueCredential();

    const res = await request(app)
      .post(`/api/v1/credential-records/${jti}/invalidate`)
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(200);
    expect(res.body.success).toBe(true);
    const revokedAt: string = res.body.data.revoked_at;
    expect(Number.isNaN(Date.parse(revokedAt))).toBe(false);

    const [entry] = await entriesFor(jti);
    expect(entry).toMatchObject({
      source: "ATTRIBUTE_UPDATE",
      issuerId: null,
      reason: "ATTRIBUTE_UPDATED",
    });

    // Repeating the call returns the original time (TXN-005).
    const again = await request(app)
      .post(`/api/v1/credential-records/${jti}/invalidate`)
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(200);
    expect(again.body.data.revoked_at).toBe(revokedAt);

    // Shown as Revoked.
    const list = await request(app)
      .get("/api/v1/credentials")
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(200);
    const row = (
      list.body.data as Array<{ issuerCredentialId: string; status: string }>
    ).find((c) => c.issuerCredentialId === cred.id);
    expect(row?.status).toBe("revoked");

    // A verification that would use it is refused.
    const { res: proofRes } = await presentProof(cred);
    expect(proofRes.status).toBe(400);
    expect(proofRes.body.details.code).toBe("REVOKED");
  });

  it("refuses a credential the caller does not own (403) and an unknown one (404)", async () => {
    const { jti } = await issueCredential();
    await request(app)
      .post(`/api/v1/credential-records/${jti}/invalidate`)
      .set("Authorization", `Bearer ${otherDeviceToken}`)
      .expect(403);
    await request(app)
      .post(`/api/v1/credential-records/${randomUUID()}/invalidate`)
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(404);
    await request(app)
      .post(`/api/v1/credential-records/${jti}/invalidate`)
      .expect(401);
    expect(await entriesFor(jti)).toHaveLength(0);
  });
});

describe("FT-023 Show and notify a revoked credential (FR-018)", () => {
  it("notifies with the credential named, and API-015 reports it for the wallet", async () => {
    const { jti } = await issueCredential();
    const { jti: untouched } = await issueCredential();
    const raw = revocationBody(NADRA, jti);
    await postRevocation(raw, sign(raw, nadraKeys.privateKey)).expect(200);

    expect(sendCredentialRevoked).toHaveBeenCalledTimes(1);
    const notice = sendCredentialRevoked.mock.calls[0][0];
    expect(notice.credential_id).toBe(jti);
    expect(notice.credential_name).toBe("NADRA Pakistan identity credential");

    const status = await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: [jti, untouched] })
      .expect(200);
    expect(status.body.data).toHaveLength(1);
    expect(status.body.data[0].credential_id).toBe(jti);
    expect(typeof status.body.data[0].revoked_at).toBe("string");
  });

  it("with the phone offline the revocation still stands and shows at the next wallet opening", async () => {
    const { cred, jti } = await issueCredential();
    sendCredentialRevoked.mockRejectedValueOnce(
      new Error("device unreachable"),
    );

    const raw = revocationBody(NADRA, jti);
    await postRevocation(raw, sign(raw, nadraKeys.privateKey)).expect(200);
    expect(await entriesFor(jti)).toHaveLength(1);

    // Next opening: the wallet asks API-015 instead of relying on the push.
    const status = await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: [jti] })
      .expect(200);
    expect(
      status.body.data.map((r: { credential_id: string }) => r.credential_id),
    ).toEqual([jti]);

    const { res } = await presentProof(cred);
    expect(res.body.details.code).toBe("REVOKED");
  });

  it("API-015 validates its input (at most 100 UUIDs, device JWT)", async () => {
    await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: Array.from({ length: 101 }, () => randomUUID()) })
      .expect(422);
    await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: ["nope"] })
      .expect(422);
    await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .send({ credential_ids: [] })
      .expect(401);
  });
});

// ─── Integration cases ────────────────────────────────────────────────────────

describe("IT-010 Attribute update end to end (UC-005)", () => {
  it("invalidates the old credential, accepts a proof from the re-issued one and rejects the old", async () => {
    const { cred: oldCred, jti: oldJti } = await issueCredential();

    await request(app)
      .post(`/api/v1/credential-records/${oldJti}/invalidate`)
      .set("Authorization", `Bearer ${deviceToken}`)
      .expect(200);

    // FR-014: the issuer re-issues for the updated attribute.
    const { cred: newCred, jti: newJti } = await issueCredential();
    expect(newJti).not.toBe(oldJti);

    const oldProof = await presentProof(oldCred);
    expect(oldProof.res.status).toBe(400);
    expect(oldProof.res.body.details.code).toBe("REVOKED");

    const newProof = await presentProof(newCred);
    expect(newProof.res.status).toBe(200);
    expect(newProof.res.body.data.outcome).toBe("VERIFIED");
  });
});

describe("IT-011 Issuer revocation end to end (UC-012)", () => {
  it("updates the registry, notifies, reports Revoked, and rejects a later proof with REVOKED", async () => {
    const { cred, jti } = await issueCredential();

    // Before: the credential verifies.
    const before = await presentProof(cred);
    expect(before.res.status).toBe(200);

    const raw = revocationBody(NADRA, jti);
    await postRevocation(raw, sign(raw, nadraKeys.privateKey)).expect(200);
    expect(sendCredentialRevoked).toHaveBeenCalledTimes(1);

    const status = await request(app)
      .post("/api/v1/credential-records/revocation-status")
      .set("Authorization", `Bearer ${deviceToken}`)
      .send({ credential_ids: [jti] })
      .expect(200);
    expect(status.body.data).toHaveLength(1);

    // After: effective immediately (NFR-013).
    const after = await presentProof(cred);
    expect(after.res.status).toBe(400);
    expect(after.res.body.details.code).toBe("REVOKED");

    const outcome = await request(app)
      .get(`/api/v1/verification/sessions/${after.sessionId}/outcome`)
      .set("x-api-key", SHOP_API_KEY)
      .expect(200);
    expect(outcome.body.data.outcome).toBe("FAILED");

    // BR-015: the stored outcome carries no claim value.
    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: after.sessionId },
    });
    expect(Object.keys(stored!).sort()).toEqual([
      "condition",
      "createdAt",
      "id",
      "issuer",
      "outcome",
      "proofHash",
      "requestId",
      "verifiedAt",
    ]);
  });
});

// ─── Metadata only (BR-015, NFR-010) ──────────────────────────────────────────

describe("Audit records of this slice are metadata only", () => {
  it("carry no name, email or claim value", async () => {
    const audits = await prisma.auditLog.findMany({
      where: { eventType: { in: ["revocation_added", "revocation_rejected"] } },
    });
    expect(audits.length).toBeGreaterThan(0);
    const allowed = new Set([
      "subject_type",
      "subject_id",
      "source",
      "issuer_id",
      "reason",
      "code",
      "issuer_code",
      "credential_id",
    ]);
    for (const a of audits) {
      for (const key of Object.keys(a.metadata as Record<string, unknown>)) {
        expect(allowed.has(key)).toBe(true);
      }
      expect(JSON.stringify(a.metadata)).not.toMatch(
        /AGE_OVER|NATIONALITY|@|true/,
      );
    }
  });
});

// ─── ALG-002 device key (runs last: it revokes this user's device key) ────────

describe("UT-013 ALG-002 rejects a proof bound to a revoked device key", () => {
  it("gives FAILED with REVOKED once the device key is in the registry", async () => {
    const { cred } = await issueCredential();
    const ok = await presentProof(cred);
    expect(ok.res.status).toBe(200);

    // FR-037 account recovery would do this for the old phone (BR-007).
    await revocationService.revokeDeviceKey(userKeys.publicKey);

    const after = await presentProof(cred);
    expect(after.res.status).toBe(400);
    expect(after.res.body.details.code).toBe("REVOKED");
  });
});
