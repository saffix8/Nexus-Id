/**
 * account-recovery.test.ts
 *
 * FR-037 Account Recovery via Re-Issuance (UC-007, SCR-016, Fig. 4.9), real
 * crypto end to end:
 *   • this backend (supertest),
 *   • simulated NADRA and HEC issuers over real HTTP that run the SAME
 *     RecoveryIssuer code as the real issuer services (@nexusid/sd-jwt/recovery),
 *   • the REAL mobile recovery module (apps/mobile/src/lib/recovery.ts) and the
 *     real mobile IF-001 issuer client for re-issuance. Only the Keystore is a
 *     test key pair (it cannot run in Node).
 *
 *   FT-042   recover the account; a failed re-verification changes nothing
 *   IT-013   portal → issuers → backend → new phone; old phone's proof REVOKED
 *   BRT-025  BR-007/BR-024 R1: password + confirmations → old key revoked
 *   BRT-026  BR-024 R2: wrong password → denied, account and key unchanged
 *   BRT-027  BR-024 R3: issuer cannot confirm → denied, account unchanged
 *   UT-028   ALG-007 refuses a revoked device key (DEVICE_REVOKED)
 *   BR-002 / BR-022 the recovery code is single use and lives 120 s
 */

import { jest } from "@jest/globals";
import express, { type Request } from "express";
import type { AddressInfo } from "net";
import type { Server } from "http";

type SendResult = { success: boolean; message_id?: string; error?: string };
jest.unstable_mockModule("../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendCredentialRevoked: jest
      .fn<() => Promise<SendResult>>()
      .mockResolvedValue({ success: true }),
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../index.js");
const { revocationService, deviceKeyId } =
  await import("../services/revocation.service.js");
const { emailService } = await import("../services/email.service.js");
const { issueToken } = await import("../controllers/web-auth.controller.js");

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { createHash, createSign, randomUUID } from "crypto";
import {
  RecoveryIssuer,
  RecoveryIssuerError,
  signRecoveryConfirmation,
} from "@nexusid/sd-jwt/recovery";
import {
  generateTestKeyPair,
  generateTestProof,
  type TestKeyPair,
} from "./helpers.js";
import type { SDJWTCredential, RawClaim } from "@nexusid/types";

const prisma = new PrismaClient();
const MOBILE = "../../../../apps/mobile/src";
const SHOP_API_KEY = "recovery-test-shop-key";
const NADRA = "nadra.gov.pk";
const HEC = "hec.gov.pk";

const EMAIL = "ayesha.recovery@nexusid.test";
const PASSWORD = "Recover#Pass2026";
const CNIC = "35202-4455667-3";
const PHONE = "03215550147";
const DEGREE = {
  degree_number: "HEC-2022-778812",
  university: "Quaid-e-Azam Testing University",
  student_name: "Ayesha Siddiqa Khan",
};
const VALUES = [CNIC, PHONE, "3520244556673", ...Object.values(DEGREE)];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sign(data: string, privateKeyPem: string): string {
  return createSign("SHA256").update(data).sign(privateKeyPem, "base64");
}

function jtiOf(cred: SDJWTCredential): string {
  return JSON.parse(
    Buffer.from(cred.sd_jwt.split("~")[0].split(".")[1], "base64url").toString(
      "utf8",
    ),
  ).jti as string;
}

function listen(
  app: express.Express,
): Promise<{ server: Server; url: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

// ─── Simulated issuers (IF-001, API-011) ─────────────────────────────────────

type Category = "identity" | "education";

interface FakeIssuer {
  did: string;
  keys: TestKeyPair;
  url: string;
  server: Server;
  lastOtp: string | null;
  /** Every request body, to prove what reached the issuer and what did not. */
  bodies: string[];
}

const CLAIMS: Record<Category, RawClaim[]> = {
  identity: [
    { field: "AGE_OVER_18", value: true },
    { field: "NATIONALITY_PAKISTANI", value: true },
  ],
  education: [{ field: "DEGREE_BACHELOR_OR_HIGHER", value: true }],
};

async function mint(
  category: Category,
  issuer: { did: string; keys: TestKeyPair },
  holderPublicKey: string,
): Promise<SDJWTCredential> {
  const { createCredential } = await import("@nexusid/sd-jwt/issuer");
  return createCredential({
    claims: CLAIMS[category],
    alwaysVisibleClaims: { credential_type: category, issuer_name: issuer.did },
    issuerDID: issuer.did,
    holderPublicKey,
    issuerPrivateKey: issuer.keys.privateKey,
    keyId: `${category}-test-key`,
    expiresInDays: 365,
  });
}

async function startIssuer(category: Category): Promise<FakeIssuer> {
  const did = category === "identity" ? NADRA : HEC;
  const keys = await generateTestKeyPair();
  const prefix =
    category === "identity"
      ? "/api/v1/credentials/nadra"
      : "/api/v1/credentials/hec";
  const recovery = new RecoveryIssuer<{ verified: true }>({
    issuerDID: did,
    keyId: `${category}-test-key`,
    category,
    privateKey: () => keys.privateKey,
  });
  const state = { lastOtp: null as string | null, bodies: [] as string[] };
  const sessions = new Map<string, string>();
  const app = express();
  app.use(express.json());
  app.use((req: Request, _res, next) => {
    state.bodies.push(JSON.stringify(req.body ?? {}));
    next();
  });
  const denied = (res: express.Response) =>
    res
      .status(401)
      .json({
        success: false,
        error: "The issuer could not confirm your identity.",
      });

  if (category === "identity") {
    app.post(`${prefix}/verify`, (req, res) => {
      if (req.body.cnic !== CNIC || req.body.phone !== PHONE)
        return denied(res);
      const sessionId = randomUUID();
      const otp = String(100000 + Math.floor(Math.random() * 900000));
      sessions.set(sessionId, otp);
      state.lastOtp = otp;
      res.json({
        success: true,
        data: { session_id: sessionId, status: "otp_sent" },
      });
    });
    app.post(`${prefix}/reverify`, async (req, res) => {
      if (sessions.get(req.body.session_id) !== req.body.otp)
        return denied(res);
      sessions.delete(req.body.session_id);
      res.json({
        success: true,
        data: await recovery.confirm(req.body.account_id, { verified: true }),
      });
    });
  } else {
    app.post(`${prefix}/reverify`, async (req, res) => {
      if (req.body.degree_number !== DEGREE.degree_number) return denied(res);
      res.json({
        success: true,
        data: await recovery.confirm(req.body.account_id, { verified: true }),
      });
    });
  }
  app.post(`${prefix}/reissue`, async (req, res) => {
    try {
      const credential = await recovery.reissue(req.body.confirmation, () =>
        mint(category, { did, keys }, req.body.user_public_key),
      );
      res.json({ success: true, data: { credential } });
    } catch (err) {
      if (err instanceof RecoveryIssuerError) {
        res
          .status(err.statusCode)
          .json({ success: false, error: err.message, code: err.code });
        return;
      }
      throw err;
    }
  });

  const { server, url } = await listen(app);
  return Object.assign(state, { did, keys, url, server });
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

let app: ReturnType<typeof createApp>;
const issuers = {} as Record<Category, FakeIssuer>;
let oldKeys: TestKeyPair; // the lost phone
let newKeys: TestKeyPair; // the new phone
let strayKeys: TestKeyPair;
let userId: string;
let oldToken: string;
let shopId: string;
let pairingToken: string;
const oldCreds = {} as Record<Category, SDJWTCredential>;

/* eslint-disable @typescript-eslint/no-explicit-any */
let recoverOnThisDevice: any;
let issuerService: any;
let boundToKey: (cred: SDJWTCredential, pem: string) => boolean;

/** API-018 — what the recovery page's first step does. */
async function passwordLogin(password = PASSWORD) {
  return request(app)
    .post("/api/v1/auth/login")
    .send({ email: EMAIL, password });
}

async function portalToken(): Promise<string> {
  const res = await passwordLogin();
  expect(res.status).toBe(200);
  return res.body.data.token as string;
}

/** Step 2 as the recovery page does it: straight to each issuer (IF-001). */
async function reverifyNadra(accountId = userId): Promise<string> {
  const v = await fetch(
    `${issuers.identity.url}/api/v1/credentials/nadra/verify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cnic: CNIC, phone: PHONE }),
    },
  ).then((r) => r.json());
  const r = await fetch(
    `${issuers.identity.url}/api/v1/credentials/nadra/reverify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: v.data.session_id,
        otp: issuers.identity.lastOtp,
        account_id: accountId,
      }),
    },
  ).then((r) => r.json());
  return r.data.confirmation as string;
}

async function reverifyHec(
  degree = DEGREE,
): Promise<{ status: number; confirmation?: string }> {
  const res = await fetch(
    `${issuers.education.url}/api/v1/credentials/hec/reverify`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...degree, account_id: userId }),
    },
  );
  const body = await res.json();
  return { status: res.status, confirmation: body.data?.confirmation };
}

function confirm(token: string, confirmations: string[]) {
  return request(app)
    .post("/api/v1/recovery/confirm")
    .set("Authorization", `Bearer ${token}`)
    .send({ confirmations });
}

function registerNewDevice(
  code: string,
  keys: TestKeyPair,
  challengeId: string,
  signer = keys,
) {
  return request(app)
    .post("/api/v1/recovery/devices")
    .send({
      challenge: code,
      public_key: keys.publicKey,
      signature: sign(
        `nexusid-qr:RECOVERY:${challengeId}:${code}`,
        signer.privateKey,
      ),
      push_token: "new-phone-fcm",
      device_info: { model: "Pixel 9" },
    });
}

async function snapshot() {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return {
    publicKey: user.publicKey,
    pushToken: user.pushToken,
    sessionEpoch: user.sessionEpoch,
    credentials: await prisma.credential.findMany({
      where: { userId },
      select: { credentialJti: true, status: true },
      orderBy: { credentialJti: "asc" },
    }),
    recoveries: await prisma.accountRecovery.count({ where: { userId } }),
    oldKeyRevoked: await revocationService.isDeviceKeyRevoked(
      oldKeys.publicKey,
    ),
  };
}

/** API-030 + API-032 + API-035 — a relayed session answered with `cred`. */
async function presentProof(
  cred: SDJWTCredential,
  holder: TestKeyPair,
  token: string,
) {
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
  const proof = await generateTestProof(cred, holder.privateKey, {
    requestedFields: ["AGE_OVER_18"],
    verifierId: shopId,
    nonce,
  });
  return request(app)
    .post("/api/v1/verification/submit-proof")
    .set("Authorization", `Bearer ${token}`)
    .send({ verification_requestId: sessionId, proof });
}

async function registerRecord(
  token: string,
  cred: SDJWTCredential,
  category: Category,
) {
  return request(app)
    .post("/api/v1/credential-records")
    .set("Authorization", `Bearer ${token}`)
    .send({
      credential_id: jtiOf(cred),
      issuer_id: cred.issuer,
      category,
      expires_at: cred.expires_at,
    });
}

beforeAll(async () => {
  [oldKeys, newKeys, strayKeys] = await Promise.all([
    generateTestKeyPair(),
    generateTestKeyPair(),
    generateTestKeyPair(),
  ]);
  issuers.identity = await startIssuer("identity");
  issuers.education = await startIssuer("education");

  process.env.NADRA_ISSUER_URL = issuers.identity.url;
  process.env.HEC_ISSUER_URL = issuers.education.url;
  ({ recoverOnThisDevice } = await import(`${MOBILE}/lib/recovery`));
  ({ issuerService } = await import(`${MOBILE}/services/issuer.service`));
  ({ boundToKey } = await import(`${MOBILE}/lib/wallet-management`));

  app = createApp();

  await prisma.$transaction([
    prisma.usedNonce.deleteMany(),
    prisma.verificationResult.deleteMany(),
    prisma.verificationRequest.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.fraudFlag.deleteMany(),
    prisma.credential.deleteMany(),
    prisma.devicePairing.deleteMany(),
    prisma.portalSignIn.deleteMany(),
    prisma.accountRecovery.deleteMany(),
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
        jwksUrl: `${issuers.identity.url}/.well-known/jwks.json`,
        publicKey: issuers.identity.keys.publicKey,
      },
      {
        issuerId: HEC,
        name: "Higher Education Commission",
        category: "education",
        jwksUrl: `${issuers.education.url}/.well-known/jwks.json`,
        publicKey: issuers.education.keys.publicKey,
      },
    ],
  });

  // Shop A with AGE_OVER_18 and a known API key.
  const reg = await request(app)
    .post("/api/v1/verifiers/register")
    .send({
      email: "shop@recovery.test",
      password: "ShopPass#2026",
      displayName: "Shop A",
      domain: "shop-recovery.test",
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

  // The End User before the loss: account (API-017), phone key (FR-002),
  // a NADRA and an HEC credential bound to it (API-014), a paired browser.
  const account = await request(app)
    .post("/api/v1/auth/register")
    .send({ name: "Ayesha Khan", email: EMAIL, password: PASSWORD })
    .expect(201);
  oldToken = account.body.data.token;
  userId = JSON.parse(
    Buffer.from(oldToken.split(".")[1], "base64url").toString(),
  ).sub;
  await request(app)
    .put("/api/v1/users/me/public-key")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({ public_key: oldKeys.publicKey })
    .expect(200);
  for (const c of ["identity", "education"] as Category[]) {
    oldCreds[c] = await mint(c, issuers[c], oldKeys.publicKey);
    expect((await registerRecord(oldToken, oldCreds[c], c)).status).toBe(201);
  }
  const qr = await request(app)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "PAIRING" })
    .expect(201);
  pairingToken = qr.body.data.pairingToken;
  await request(app)
    .post("/api/v1/qr-challenges/redeem")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({
      challengeId: qr.body.data.challengeId,
      code: qr.body.data.code,
      signature: sign(
        `nexusid-qr:PAIRING:${qr.body.data.challengeId}:${qr.body.data.code}`,
        oldKeys.privateKey,
      ),
    })
    .expect(200);
});

afterAll(async () => {
  await Promise.all(
    Object.values(issuers).map((i) => new Promise((r) => i.server.close(r))),
  );
  await prisma.$disconnect();
});

// ─── The story, in order ─────────────────────────────────────────────────────

describe("FR-037 account recovery (FT-042, IT-013)", () => {
  let before: Awaited<ReturnType<typeof snapshot>>;
  let nadraConfirmation: string;
  let hecConfirmation: string;
  let staleCode: { challengeId: string; code: string };
  let liveCode: {
    challengeId: string;
    code: string;
    qrPayload: string;
    pollToken: string;
  };
  let newToken: string;
  let newCreds: Record<string, SDJWTCredential>;

  it("starts with a working phone: its proof verifies", async () => {
    const res = await presentProof(oldCreds.identity, oldKeys, oldToken);
    expect(res.status).toBe(200);
    before = await snapshot();
    expect(before.oldKeyRevoked).toBe(false);
  });

  it("BRT-026: a wrong password is refused and nothing changes", async () => {
    const res = await passwordLogin("Wrong#Pass2026");
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Invalid email or password");
    expect(await snapshot()).toEqual(before);
  });

  it("BRT-024 freshness: a phone QR sign-in session cannot start recovery", async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const { token } = await issueToken(user, "qr");
    nadraConfirmation = await reverifyNadra();
    const res = await confirm(token, [nadraConfirmation]);
    expect(res.status).toBe(401);
    expect(res.body.details.code).toBe("PASSWORD_LOGIN_REQUIRED");
    expect(await snapshot()).toEqual(before);
  });

  it("BRT-027 / UC-007 5.E1: the issuer cannot confirm → recovery denied, account unchanged", async () => {
    const token = await portalToken();
    const hec = await reverifyHec({
      ...DEGREE,
      degree_number: "HEC-2022-000000",
    });
    expect(hec.status).toBe(401);
    expect(hec.confirmation).toBeUndefined();

    // Only NADRA confirmed; the account also holds an HEC credential.
    const res = await confirm(token, [nadraConfirmation]);
    expect(res.status).toBe(422);
    expect(res.body.details.code).toBe("MISSING_CONFIRMATION");
    expect(res.body.error).toContain("education");

    expect(await snapshot()).toEqual(before);
    // The old phone is still fully working.
    expect(
      (await presentProof(oldCreds.identity, oldKeys, oldToken)).status,
    ).toBe(200);
    const denied = await prisma.auditLog.findFirst({
      where: {
        eventType: "account_recovery_denied",
        metadata: { path: ["code"], equals: "MISSING_CONFIRMATION" },
      },
    });
    expect(denied).not.toBeNull();
  });

  it("refuses a forged, foreign-account or mis-issued confirmation", async () => {
    const token = await portalToken();
    hecConfirmation = (await reverifyHec()).confirmation!;

    // Signed with a key that is not NADRA's registry key.
    const forged = await signRecoveryConfirmation({
      issuerDID: NADRA,
      keyId: "x",
      issuerPrivateKey: strayKeys.privateKey,
      accountId: userId,
      category: "identity",
    });
    const r1 = await confirm(token, [forged.confirmation, hecConfirmation]);
    expect(r1.status).toBe(400);
    expect(r1.body.details.code).toBe("INVALID_CONFIRMATION");

    // A real NADRA confirmation, but for someone else's account.
    const foreign = await reverifyNadra(randomUUID());
    const r2 = await confirm(token, [foreign, hecConfirmation]);
    expect(r2.status).toBe(400);
    expect(r2.body.details.code).toBe("INVALID_CONFIRMATION");

    // HEC signing an "identity" confirmation does not cover NADRA's credential.
    const wrongIssuer = await signRecoveryConfirmation({
      issuerDID: HEC,
      keyId: "x",
      issuerPrivateKey: issuers.education.keys.privateKey,
      accountId: userId,
      category: "identity",
    });
    const r3 = await confirm(token, [
      wrongIssuer.confirmation,
      hecConfirmation,
    ]);
    expect(r3.status).toBe(422);

    expect(await snapshot()).toEqual(before);
  });

  it("BRT-025 / BR-007: password + every confirmation → old key revoked at once, 120 s single-use QR", async () => {
    const token = await portalToken();
    const t0 = Date.now();
    const res = await confirm(token, [nadraConfirmation, hecConfirmation]);
    expect(res.status).toBe(200);
    const rc = res.body.data.recovery_challenge;
    expect(res.body.data.previous_device_revoked).toBe(true);
    expect(res.body.data.categories.sort()).toEqual(["education", "identity"]);
    expect(rc.qrPayload).toContain("t=RECOVERY");
    // BR-022: 120 s validity
    const ttl = Date.parse(rc.expiresAt) - t0;
    expect(ttl).toBeGreaterThan(118_000);
    expect(ttl).toBeLessThanOrEqual(121_000);
    staleCode = { challengeId: rc.challengeId, code: rc.code };

    // From this moment: the old key is in the registry, the old phone's
    // session is over, and the recovery session itself is spent.
    const entry = await prisma.revocationEntry.findUnique({
      where: {
        subjectType_subjectId: {
          subjectType: "DEVICE_KEY",
          subjectId: deviceKeyId(oldKeys.publicKey)!,
        },
      },
    });
    expect(entry).toMatchObject({
      source: "ACCOUNT_RECOVERY",
      reason: "DEVICE_KEY_REPLACED",
    });
    expect(
      await revocationService.isRevoked({
        credentialId: null,
        deviceKeys: [oldKeys.publicKey],
      }),
    ).toBe(true);
    const oldSession = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${oldToken}`);
    expect(oldSession.status).toBe(401);
    expect(
      (await confirm(token, [nadraConfirmation, hecConfirmation])).status,
    ).toBe(401);

    // Audit: recovery confirmed, metadata only.
    const audit = await prisma.auditLog.findFirst({
      where: { eventType: "account_recovery_confirmed" },
    });
    expect(audit?.metadata).toMatchObject({
      user_id: userId,
      recovery_id: rc.challengeId,
      previous_device_revoked: true,
    });
  });

  it("BR-002: an expired code is refused; a new code supersedes it", async () => {
    // Let the first code run out.
    await prisma.accountRecovery.update({
      where: { id: staleCode.challengeId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await registerNewDevice(
      staleCode.code,
      newKeys,
      staleCode.challengeId,
    );
    expect(expired.status).toBe(410);
    expect(expired.body.details.code).toBe("CODE_EXPIRED");

    // The page asks for the password again and reuses the confirmations.
    const res = await confirm(await portalToken(), [
      nadraConfirmation,
      hecConfirmation,
    ]);
    expect(res.status).toBe(200);
    liveCode = res.body.data.recovery_challenge;

    const poll = await request(app)
      .get(`/api/v1/qr-challenges/${liveCode.challengeId}`)
      .set("x-challenge-token", liveCode.pollToken)
      .expect(200);
    expect(poll.body.data).toMatchObject({
      purpose: "RECOVERY",
      state: "PENDING",
      recovery: {
        deviceLinked: false,
        credentialsExpected: 2,
        credentialsReissued: 0,
        completed: false,
      },
    });
  });

  it("ALG-007: the code must be signed by the key being registered; the revoked key is refused (UT-028)", async () => {
    const wrongSigner = await registerNewDevice(
      liveCode.code,
      newKeys,
      liveCode.challengeId,
      strayKeys,
    );
    expect(wrongSigner.status).toBe(401);
    expect(wrongSigner.body.details.code).toBe("INVALID_SIGNATURE");

    const oldKeyAgain = await registerNewDevice(
      liveCode.code,
      oldKeys,
      liveCode.challengeId,
    );
    expect(oldKeyAgain.status).toBe(403);
    expect(oldKeyAgain.body.details.code).toBe("DEVICE_REVOKED");

    const unknown = await registerNewDevice(
      "not-a-real-code",
      newKeys,
      liveCode.challengeId,
    );
    expect(unknown.status).toBe(400);
    expect(unknown.body.details.code).toBe("INVALID_CODE");
  });

  it("IT-013: the new phone links with the code, re-issues from the issuers, and recovery completes", async () => {
    const accepted: string[] = [];
    const outcome = await recoverOnThisDevice(
      { challengeId: liveCode.challengeId, code: liveCode.code },
      {
        newDeviceKey: async () => newKeys.publicKey, // Keystore: public half only
        sign: async (data: string) => sign(data, newKeys.privateKey),
        pushToken: async () => "new-phone-fcm",
        deviceInfo: () => ({ model: "Pixel 9" }),
        registerDevice: async (body: unknown) => {
          const res = await request(app)
            .post("/api/v1/recovery/devices")
            .send(body as object);
          expect(res.status).toBe(201);
          return res.body.data;
        },
        signedIn: (reg: { token: string }) => {
          newToken = reg.token;
        },
        reissue: (category: string, confirmation: string, pem: string) =>
          issuerService.reissueForRecovery(category, confirmation, pem),
        accept: async (
          category: Category,
          credential: SDJWTCredential,
          pem: string,
        ) => {
          expect(credential.issuer).toBe(category === "identity" ? NADRA : HEC);
          expect(boundToKey(credential, pem)).toBe(true);
          expect(boundToKey(credential, oldKeys.publicKey)).toBe(false);
          expect(
            (await registerRecord(newToken, credential, category)).status,
          ).toBe(201);
          accepted.push(category);
          (newCreds ??= {})[category] = credential;
        },
      },
    );
    expect(outcome).toEqual({
      userId,
      reissued: ["identity", "education"].filter((c) => accepted.includes(c)),
      failed: [],
    });
    expect(accepted.sort()).toEqual(["education", "identity"]);

    // The new device key is the account's key now.
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.publicKey).toBe(newKeys.publicKey);
    expect(user.pushToken).toBe("new-phone-fcm");

    // FR-037 AC5: the portal's poll reports completion.
    const poll = await request(app)
      .get(`/api/v1/qr-challenges/${liveCode.challengeId}`)
      .set("x-challenge-token", liveCode.pollToken)
      .expect(200);
    expect(poll.body.data).toMatchObject({
      state: "REDEEMED",
      recovery: {
        deviceLinked: true,
        credentialsExpected: 2,
        credentialsReissued: 2,
        completed: true,
      },
    });

    // UC-007 step 10: confirmation email, and the audit record (metadata only).
    const mail = emailService.outbox.filter((m) => m.userId === userId);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({
      to: EMAIL,
      subject: "Your NexusID account was recovered",
    });
    const done = await prisma.auditLog.findFirst({
      where: { eventType: "account_recovery_completed" },
    });
    expect(done?.metadata).toEqual({
      user_id: userId,
      recovery_id: liveCode.challengeId,
      categories: expect.arrayContaining(["identity", "education"]),
    });
  });

  it("BR-002: the code works once", async () => {
    const again = await registerNewDevice(
      liveCode.code,
      newKeys,
      liveCode.challengeId,
    );
    expect(again.status).toBe(409);
    expect(again.body.details.code).toBe("CODE_USED");
  });

  it("IT-013 / FR-037 AC3: a proof signed with the old device key is rejected with REVOKED", async () => {
    const oldProof = await presentProof(oldCreds.identity, oldKeys, newToken);
    expect(oldProof.status).toBe(400);
    expect(oldProof.body.details.code).toBe("REVOKED");

    // The re-issued credential on the new phone verifies.
    const newProof = await presentProof(newCreds.identity, newKeys, newToken);
    expect(newProof.status).toBe(200);
  });

  it("a confirmation cannot recover the account twice, and the issuer re-issues once", async () => {
    const res = await confirm(await portalToken(), [
      nadraConfirmation,
      hecConfirmation,
    ]);
    expect(res.status).toBe(409);
    expect(res.body.details.code).toBe("CONFIRMATION_USED");

    await expect(
      issuerService.reissueForRecovery(
        "identity",
        nadraConfirmation,
        strayKeys.publicKey,
      ),
    ).rejects.toMatchObject({ status: 409 });

    // Refused attempts leave the recovered account alone.
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(user.publicKey).toBe(newKeys.publicKey);
  });

  it("BR-015: no claim or attribute value reached the backend's records", async () => {
    const audit = JSON.stringify(
      await prisma.auditLog.findMany({
        where: { eventType: { startsWith: "account_recovery" } },
      }),
      (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    );
    const rows = JSON.stringify(
      await prisma.accountRecovery.findMany({ where: { userId } }),
    );
    for (const v of [...VALUES, EMAIL, PASSWORD]) {
      expect(audit).not.toContain(v);
      expect(rows).not.toContain(v);
    }
    // A stored confirmation carries issuer, account, category, ID and expiry only.
    const row = await prisma.accountRecovery.findFirstOrThrow({
      where: { id: liveCode.challengeId },
    });
    const conf = (row.confirmations as Array<{ confirmation: string }>)[0]
      .confirmation;
    const payload = JSON.parse(
      Buffer.from(conf.split(".")[1], "base64url").toString(),
    );
    expect(Object.keys(payload).sort()).toEqual([
      "category",
      "exp",
      "iat",
      "iss",
      "jti",
      "purpose",
      "sub",
    ]);
    // The re-verification values went to the issuers, not to NexusID.
    expect(issuers.identity.bodies.join()).toContain(CNIC);
  });
});

describe("UT-028 ALG-007 refuses a revoked device key", () => {
  it("rejects the revoked key at device login, key update and device registration", async () => {
    // A second account whose stored key is (somehow) the revoked one.
    const other = await prisma.user.create({
      data: { publicKey: oldKeys.publicKey },
    });
    const challenge = "ut028-" + randomUUID();
    const login = await request(app)
      .post("/api/v1/users/login")
      .send({
        user_id: other.id,
        challenge,
        signature: sign(challenge, oldKeys.privateKey),
      });
    expect(login.status).toBe(403);
    expect(login.body.details.code).toBe("DEVICE_REVOKED");

    const reg = await request(app)
      .post("/api/v1/users/register")
      .send({
        user_id: randomUUID(),
        public_key: oldKeys.publicKey,
        push_token: "x",
      });
    expect(reg.status).toBe(403);
    expect(reg.body.details.code).toBe("DEVICE_REVOKED");

    const put = await request(app)
      .put("/api/v1/users/me/public-key")
      .set("Authorization", `Bearer ${currentToken}`)
      .send({ public_key: oldKeys.publicKey });
    expect(put.status).toBe(403);
    expect(put.body.details.code).toBe("DEVICE_REVOKED");
  });

  let currentToken = "";
  beforeAll(async () => {
    currentToken = await portalToken();
  });
});
