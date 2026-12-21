// Authored by Hussain Abdullah
/**
 * portal-reverify.test.ts — re-verification of the portal FRs, real crypto
 *
 *   FT-041 / IT-012  FR-036, BR-016, UC-013  QR sign-in: paired phone → session, no password;
 *                    unpaired phone refused; code reuse refused; expired code refused
 *   FT-043           FR-038                  dashboard data (pairings, history) listed;
 *                    after revoking a pairing, requests from that browser no longer reach the device
 *   FT-047           FR-042                  SP analytics (API-047/048): totals and log, no End User data
 *
 * FT-040 (FR-035 role selection) is a portal page; checked over HTTP against the running portal.
 */

import { jest } from "@jest/globals";

type SendResult = { success: boolean; message_id?: string; error?: string };
const sendVerificationRequest =
  jest.fn<(args: unknown) => Promise<SendResult>>();

jest.unstable_mockModule("../services/notification.service.js", () => ({
  notificationService: {
    sendVerificationRequest,
    sendCredentialRevoked: jest.fn(),
    sendVerificationComplete: jest.fn(),
    sendBatchNotifications: jest.fn(),
  },
  NotificationService: jest.fn(),
}));

const { createApp } = await import("../index.js");
const { resetVerifierRateLimit } =
  await import("../middleware/rate-limit.middleware.js");

import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { createHash, createSign, randomUUID } from "crypto";
import { generateTestKeyPair, type TestKeyPair } from "./helpers.js";

const prisma = new PrismaClient();
const app = createApp();
const tag = randomUUID().slice(0, 8);
const SHOP_API_KEY = `portal-reverify-key-${tag}`;

let phoneKeys: TestKeyPair;
let strangerKeys: TestKeyPair;
let userId: string;
let deviceToken: string;
let shopId: string;
const userIds: string[] = [];

function sign(data: string, pem: string): string {
  const s = createSign("SHA256");
  s.update(data);
  return s.sign(pem, "base64");
}

async function registerDevice(keys: TestKeyPair) {
  const id = randomUUID();
  userIds.push(id);
  await request(app)
    .post("/api/v1/users/register")
    .send({ user_id: id, public_key: keys.publicKey, push_token: `fcm-${id}` })
    .expect(201);
  const challenge = `portal-${randomUUID()}`;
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

async function newSignInQr() {
  const res = await request(app)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "SIGN_IN" })
    .expect(201);
  return res.body.data as {
    challengeId: string;
    code: string;
    pollToken: string;
  };
}

function redeem(
  token: string,
  challengeId: string,
  code: string,
  purpose: string,
  pem: string,
) {
  return request(app)
    .post("/api/v1/qr-challenges/redeem")
    .set("Authorization", `Bearer ${token}`)
    .send({
      challengeId,
      code,
      signature: sign(`nexusid-qr:${purpose}:${challengeId}:${code}`, pem),
    });
}

async function pairBrowser(): Promise<{
  pairingToken: string;
  challengeId: string;
}> {
  const qr = await request(app)
    .post("/api/v1/qr-challenges")
    .send({ purpose: "PAIRING" })
    .expect(201);
  const { challengeId, code, pairingToken } = qr.body.data;
  await redeem(
    deviceToken,
    challengeId,
    code,
    "PAIRING",
    phoneKeys.privateKey,
  ).expect(200);
  return { pairingToken, challengeId };
}

async function openSession() {
  const s = await request(app)
    .post("/api/v1/verification/sessions")
    .set("x-api-key", SHOP_API_KEY)
    .send({ predicate: "AGE_OVER_18" })
    .expect(201);
  return s.body.data as { sessionId: string; nonce: string };
}

function relay(pairingToken: string, s: { sessionId: string; nonce: string }) {
  return request(app)
    .post("/api/v1/verification/request")
    .set("x-pairing-token", pairingToken)
    .send({ ...s, pageUrl: `https://shop-${tag}.test/checkout` });
}

beforeAll(async () => {
  [phoneKeys, strangerKeys] = await Promise.all([
    generateTestKeyPair(),
    generateTestKeyPair(),
  ]);
  ({ id: userId, token: deviceToken } = await registerDevice(phoneKeys));

  const reg = await request(app)
    .post("/api/v1/verifiers/register")
    .send({
      email: `shop-${tag}@portal.test`,
      password: "ShopPass#2026",
      displayName: `Portal Shop ${tag}`,
      domain: `shop-${tag}.test`,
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
});

beforeEach(() => {
  resetVerifierRateLimit();
  sendVerificationRequest.mockReset();
  sendVerificationRequest.mockResolvedValue({ success: true, message_id: "m" });
});

afterAll(async () => {
  await prisma.verificationRequest.deleteMany({
    where: { verifierId: shopId },
  });
  await prisma.auditLog.deleteMany({ where: { verifierId: shopId } });
  await prisma.verifier.deleteMany({ where: { id: shopId } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

// ── FT-041 / IT-012 ──────────────────────────────────────────────────────────

describe("FT-041 / IT-012 — portal sign-in by QR code (FR-036, BR-016)", () => {
  it("paired phone signs the challenge → portal collects a session once, no password asked", async () => {
    const { challengeId, code, pollToken } = await newSignInQr();

    const pending = await request(app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-challenge-token", pollToken)
      .expect(200);
    expect(pending.body.data.state).toBe("PENDING");
    expect(pending.body.data.sessionToken).toBeUndefined();

    await redeem(
      deviceToken,
      challengeId,
      code,
      "SIGN_IN",
      phoneKeys.privateKey,
    ).expect(200);

    const collected = await request(app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-challenge-token", pollToken)
      .expect(200);
    const sessionToken: string = collected.body.data.sessionToken;
    expect(sessionToken).toBeTruthy();

    // The session opens End User routes (the dashboard's API-026 / API-038).
    const me = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${sessionToken}`)
      .expect(200);
    expect(me.body.data.id).toBe(userId);
    await request(app)
      .get("/api/v1/pairings")
      .set("Authorization", `Bearer ${sessionToken}`)
      .expect(200);

    // Handed out exactly once.
    const again = await request(app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-challenge-token", pollToken)
      .expect(200);
    expect(again.body.data.sessionToken).toBeUndefined();
  });

  it("a second use of the same code is refused (409)", async () => {
    const { challengeId, code } = await newSignInQr();
    await redeem(
      deviceToken,
      challengeId,
      code,
      "SIGN_IN",
      phoneKeys.privateKey,
    ).expect(200);
    await redeem(
      deviceToken,
      challengeId,
      code,
      "SIGN_IN",
      phoneKeys.privateKey,
    ).expect(409);
  });

  it("an unpaired phone (no device key on the account) is refused", async () => {
    const email = `unpaired-${tag}@portal.test`;
    const web = await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "Unpaired", email, password: "Unpaired#2026" })
      .expect(201);
    const u = await prisma.user.findUniqueOrThrow({ where: { email } });
    userIds.push(u.id);

    const { challengeId, code, pollToken } = await newSignInQr();
    await redeem(
      web.body.data.token,
      challengeId,
      code,
      "SIGN_IN",
      strangerKeys.privateKey,
    ).expect(401);

    const status = await request(app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-challenge-token", pollToken)
      .expect(200);
    expect(status.body.data.state).toBe("PENDING");
    expect(status.body.data.sessionToken).toBeUndefined();
  });

  it("a signature from a key that is not the account's device key is refused", async () => {
    const { challengeId, code } = await newSignInQr();
    const res = await redeem(
      deviceToken,
      challengeId,
      code,
      "SIGN_IN",
      strangerKeys.privateKey,
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.body.data?.sessionToken).toBeUndefined();
  });

  it("a code older than 120 s is refused (410) — expiry simulated as 121 s", async () => {
    const { challengeId, code } = await newSignInQr();
    await prisma.portalSignIn.update({
      where: { id: challengeId },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    await redeem(
      deviceToken,
      challengeId,
      code,
      "SIGN_IN",
      phoneKeys.privateKey,
    ).expect(410);
  });
});

// ── FT-043 ───────────────────────────────────────────────────────────────────

describe("FT-043 — End User dashboard data and pairing revocation (FR-038)", () => {
  it("pairings and history are listed; after revoking, that browser's requests no longer reach the device", async () => {
    const { pairingToken } = await pairBrowser();
    const auth = { Authorization: `Bearer ${deviceToken}` };

    // Before: the relay reaches the device (push), and the End User declines it (API-036)
    // so the dashboard has a decided history entry (FR-028 lists outcomes only).
    const first = await openSession();
    await relay(pairingToken, first).expect(200);
    expect(sendVerificationRequest).toHaveBeenCalledTimes(1);
    await request(app)
      .post(`/api/v1/verification/reject/${first.sessionId}`)
      .set(auth)
      .expect(200);

    const pairings = await request(app)
      .get("/api/v1/pairings")
      .set(auth)
      .expect(200);
    const active = pairings.body.data.filter(
      (p: { status: string }) => p.status === "paired",
    );
    expect(active.length).toBeGreaterThanOrEqual(1);
    const pairingId: string = active[0].pairingId;

    const history = await request(app)
      .get("/api/v1/verification/history")
      .set(auth)
      .expect(200);
    expect(Array.isArray(history.body.data)).toBe(true);
    expect(history.body.data.length).toBeGreaterThanOrEqual(1);
    expect(history.body.data[0]).toHaveProperty("verifierName");

    // Revoke (API-027).
    await request(app)
      .delete(`/api/v1/pairings/${pairingId}`)
      .set(auth)
      .expect(200);
    const after = await request(app)
      .get("/api/v1/pairings")
      .set(auth)
      .expect(200);
    expect(
      after.body.data.find(
        (p: { pairingId: string }) => p.pairingId === pairingId,
      ).status,
    ).toBe("revoked");

    // After: the same browser's relay is refused and nothing reaches the phone.
    sendVerificationRequest.mockClear();
    const res = await relay(pairingToken, await openSession());
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(sendVerificationRequest).not.toHaveBeenCalled();
  });
});

// ── FT-047 (FR-042) ──────────────────────────────────────────────────────────

describe("FT-047 — Service Provider analytics (FR-042, API-047/048)", () => {
  it("returns totals and a log for this provider only, with no End User data", async () => {
    const stats = await request(app)
      .get("/api/v1/analytics/verifications")
      .set("x-api-key", SHOP_API_KEY)
      .expect(200);
    expect(stats.body.data.total).toBeGreaterThanOrEqual(2);
    expect(stats.body.data.daily).toHaveLength(7);

    const recent = await request(app)
      .get("/api/v1/analytics/recent")
      .set("x-api-key", SHOP_API_KEY)
      .expect(200);
    expect(recent.body.data.length).toBe(stats.body.data.total);
    const body = JSON.stringify(recent.body);
    for (const leak of [
      userId,
      phoneKeys.publicKey.slice(30, 60),
      "userId",
      "email",
      "pushToken",
    ]) {
      expect(body).not.toContain(leak);
    }
  });
});
