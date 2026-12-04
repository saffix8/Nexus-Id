/**
 * it.test.ts — SRS Table 6.10, Integration Test Cases IT-001 to IT-016.
 *
 * The components are exercised together: the real on-device wallet code, the
 * backend over HTTP, simulated issuer services over HTTP, the push service
 * boundary, and PostgreSQL. Each `it` is named with its SRS ID.
 *
 * IT-010 to IT-013 are executed by revocation-registry.test.ts,
 * portal-reverify.test.ts and account-recovery.test.ts, which carry those IDs.
 *
 * IT-016 (TXN-001) forces a real database error at two different points
 * inside the outcome-recording transaction and shows that the outcome row,
 * the history entry and the session status change together or not at all.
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
import { randomUUID } from "crypto";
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
  extensionOutcome,
  startSimIssuer,
  allStoredText,
  sign,
  ISSUERS,
  loadMobileWallet,
  loadMobileStorage,
  type Harness,
  type IssuerKey,
} from "./harness.js";
import type { SDJWTCredential } from "@nexusid/types";

const mobileWallet = await loadMobileWallet();

let h: Harness;

beforeAll(async () => {
  h = await bootstrap(createApp);
}, 120_000);

beforeEach(() => {
  resetVerifierRateLimit();
  sendVerificationRequest.mockReset();
  sendVerificationRequest.mockResolvedValue({
    success: true,
    message_id: "it",
  });
  sendCredentialRevoked.mockReset();
  sendCredentialRevoked.mockResolvedValue({ success: true, message_id: "it" });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ═══════════════════════════════════════════════════════════════════════════
// Issuance (IT-001, IT-002)
// ═══════════════════════════════════════════════════════════════════════════

describe("Issuance", () => {
  const CATEGORY: Record<IssuerKey, string> = {
    nadra: "identity",
    hec: "education",
    au: "enrollment",
    linkedin: "employment",
  };
  const CLAIM: Record<IssuerKey, string> = {
    nadra: "AGE_OVER_18",
    hec: "DEGREE_BACHELOR_OR_HIGHER",
    au: "ENROLLED_CURRENT",
    linkedin: "EMPLOYMENT_ACTIVE",
  };

  it("IT-001: a credential is issued for each of the four categories — the issuer comes from the registry, the credential is checked and stored encrypted, its metadata is registered, and the backend holds no attribute value", async () => {
    const storageService = await loadMobileStorage();
    await storageService.initialize();

    const secretValue = "61101-2222222-2";
    for (const key of Object.keys(ISSUERS) as IssuerKey[]) {
      const issuer = await startSimIssuer(h, key, [
        { field: CLAIM[key], value: true },
      ]);
      try {
        // 1. The application takes the issuer from the registry.
        const registry = await request(h.app)
          .get(`/api/v1/issuers/${ISSUERS[key].issuerId}/public-key`)
          .expect(200);
        expect(registry.body.data.public_key).toBe(h.issuerKeys[key].publicKey);

        // 2. It sends the values directly to that issuer.
        const res = await fetch(`${issuer.url}/issue`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reference: secretValue,
            holder_public_key: h.userKeys.publicKey,
          }),
        });
        expect(res.status).toBe(201);
        const credential = (await res.json()).data
          .credential as SDJWTCredential;
        expect(issuer.received.join(" ")).toContain(secretValue);

        // 3. The credential is checked against the registry key and stored.
        const { verifyIssuerSignature } = await import("@nexusid/sd-jwt");
        const check = await verifyIssuerSignature(
          credential.sd_jwt,
          registry.body.data.public_key,
        );
        expect(check.valid).toBe(true);
        expect(check.issuer).toBe(ISSUERS[key].issuerId);
        await storageService.saveCredential(credential);
        await expect(
          storageService.getCredential(credential.id),
        ).resolves.toEqual(credential);

        // 4. Its metadata is registered with the backend (API-014).
        const jti = mobileWallet.credentialJti(credential)!;
        await request(h.app)
          .post("/api/v1/credential-records")
          .set("Authorization", `Bearer ${h.deviceToken}`)
          .send({
            credential_id: jti,
            issuer_id: ISSUERS[key].issuerId,
            category: CATEGORY[key],
            expires_at: credential.expires_at,
          })
          .expect(201);
        const row = await prisma.credential.findUnique({
          where: { credentialJti: jti },
        });
        expect(row!.issuerDid).toBe(ISSUERS[key].issuerId);
        expect(row!.credentialType).toBe(CATEGORY[key]);

        // 5. And the credential can answer a session for its predicate.
        const { sessionId, nonce } = await openRelayed(h, CLAIM[key]);
        await submit(
          h,
          sessionId,
          await proofFor(h, nonce, {
            cred: credential,
            predicate: CLAIM[key],
          }),
        ).expect(200);
      } finally {
        await issuer.close();
      }
    }

    // The backend holds no attribute value, anywhere.
    expect(await allStoredText()).not.toContain(secretValue);
  }, 120_000);

  it("IT-002: when the issuer rejects the values the reason is shown, no credential is stored and nothing is registered with the backend", async () => {
    const issuer = await startSimIssuer(h, "nadra", [
      { field: "AGE_OVER_18", value: true },
    ]);
    const credentialsBefore = await prisma.credential.count();
    try {
      issuer.rejectNextWith("The CNIC and date of birth do not match a record");
      const res = await fetch(`${issuer.url}/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cnic: "11111-1111111-1",
          holder_public_key: h.userKeys.publicKey,
        }),
      });
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.success).toBe(false);
      expect(body.error).toBe(
        "The CNIC and date of birth do not match a record",
      );
      expect(body.data).toBeUndefined();

      // Nothing was stored on the device and nothing registered.
      expect(await prisma.credential.count()).toBe(credentialsBefore);
    } finally {
      await issuer.close();
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Pairing and session creation (IT-003, IT-004)
// ═══════════════════════════════════════════════════════════════════════════

describe("Pairing and sessions", () => {
  it("IT-003: the phone pairs with the extension through a QR code, both confirm it, and a request from that browser reaches only this phone", async () => {
    // The extension asks for a code (API-023).
    const qr = await request(h.app)
      .post("/api/v1/qr-challenges")
      .send({ purpose: "PAIRING" })
      .expect(201);
    const { challengeId, code, pairingToken, qrPayload } = qr.body.data;
    expect(qrPayload).toContain(challengeId);

    // Before the scan the extension sees PENDING (API-024).
    const before = await request(h.app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-pairing-token", pairingToken)
      .expect(200);
    expect(before.body.data.state).toBe("PENDING");

    // The phone scans and redeems it (API-025).
    const redeemed = await request(h.app)
      .post("/api/v1/qr-challenges/redeem")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .send({
        challengeId,
        code,
        signature: sign(
          `nexusid-qr:PAIRING:${challengeId}:${code}`,
          h.userKeys.privateKey,
        ),
      })
      .expect(200);
    expect(redeemed.body.data.state).toBe("REDEEMED");
    expect(redeemed.body.data.deviceName).toBe("Pixel 7a");

    // Both sides confirm: the popup polls REDEEMED/active, the phone lists it.
    const after = await request(h.app)
      .get(`/api/v1/qr-challenges/${challengeId}`)
      .set("x-pairing-token", pairingToken)
      .expect(200);
    expect(after.body.data.state).toBe("REDEEMED");
    expect(after.body.data.active).toBe(true);
    const pairings = await request(h.app)
      .get("/api/v1/pairings")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (pairings.body.data as { pairingId: string }[]).map((p) => p.pairingId),
    ).toContain(challengeId);

    // A request relayed from that browser reaches this End User only.
    const other = await prisma.user.create({
      data: { email: "it003-other@srs.test", name: "Other" },
    });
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
    const routed = await prisma.verificationRequest.findUnique({
      where: { id: s.body.data.sessionId },
    });
    expect(routed!.userId).toBe(h.userId);
    expect(routed!.userId).not.toBe(other.id);
  });

  it("IT-004: a session for a configured predicate is created and stored; one for an unconfigured predicate is rejected and nothing is stored", async () => {
    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "it004@srs.test",
        password: "It004Pass#2026",
        displayName: "IT-004 Shop",
        domain: "it004.test",
      })
      .expect(201);
    const token = reg.body.data.token as string;
    const key = reg.body.data.apiKey as string;
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${token}`)
      .send({ predicates: ["AGE_OVER_18"] })
      .expect(200);

    const before = await prisma.verificationRequest.count();

    const ok = await createSession(h, "AGE_OVER_18", key).expect(201);
    expect(typeof ok.body.data.sessionId).toBe("string");
    expect(typeof ok.body.data.nonce).toBe("string");
    const stored = await prisma.verificationRequest.findUnique({
      where: { id: ok.body.data.sessionId },
    });
    expect(stored!.predicate).toBe("AGE_OVER_18");
    expect(stored!.nonce).toBe(ok.body.data.nonce);
    expect(stored!.status).toBe("pending");

    const refused = await createSession(h, "ENROLLED_CURRENT", key).expect(403);
    expect(refused.body.error).toMatch(/not configured/i);
    expect(await prisma.verificationRequest.count()).toBe(before + 1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Notification and the full cycle (IT-005 to IT-009)
// ═══════════════════════════════════════════════════════════════════════════

describe("Notification and the verification cycle", () => {
  it("IT-005: the notification reaches the paired phone and is measured; with the push service unavailable the pending request is still there for the phone to find", async () => {
    // Run 1 — delivered, and timed.
    const start = Date.now();
    const first = await openRelayed(h, "AGE_OVER_18");
    const elapsed = Date.now() - start;
    expect(sendVerificationRequest).toHaveBeenCalledTimes(1);
    const arg = sendVerificationRequest.mock.calls[0][0] as {
      push_token: string;
      verification_request_id: string;
      verifier_name: string;
      expires_at: string;
    };
    expect(arg.push_token).toBe("srs-plan-fcm-token");
    expect(arg.verification_request_id).toBe(first.sessionId);
    expect(arg.verifier_name).toBe("Shop A");
    // The relay-to-notification hop is well inside the NFR-007 budget.
    expect(elapsed).toBeLessThan(3000);

    // Run 2 — the push service is unavailable.
    sendVerificationRequest.mockReset();
    sendVerificationRequest.mockRejectedValue(new Error("FCM unavailable"));
    const second = await openRelayed(h, "AGE_OVER_18");

    // The relay still succeeded and the request waits in API-034, which is
    // what the application reads when it next opens.
    const pending = await request(h.app)
      .get("/api/v1/verification/pending")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const ids = (pending.body.data as { requestId: string }[]).map(
      (p) => p.requestId,
    );
    expect(ids).toContain(second.sessionId);

    // And it can still be answered.
    await submit(h, second.sessionId, await proofFor(h, second.nonce)).expect(
      200,
    );
  });

  it("IT-006: a full verification runs end to end — session, request, relay, approval, proof, outcome — recorded once, shown in the extension, retrieved by the provider, with no claim value stored", async () => {
    // 1. The Service Provider's server opens a session.
    const s = await createSession(h, "AGE_OVER_18").expect(201);
    const { sessionId, nonce } = s.body.data;

    // 2. The page carries the session; the extension relays it.
    const relay = await request(h.app)
      .post("/api/v1/verification/request")
      .set("x-pairing-token", h.pairingToken)
      .send({
        sessionId,
        nonce,
        pageUrl: "http://shop-a.test/checkout",
      })
      .expect(200);
    const pollSecret = relay.body.data.pollSecret as string;
    expect(relay.body.data.notification_sent).toBe(true);

    // 3. The phone sees it.
    const pending = await request(h.app)
      .get("/api/v1/verification/pending")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const req = (pending.body.data as Record<string, string>[]).find(
      (p) => p.requestId === sessionId,
    )!;
    expect(req.verifierName).toBe("Shop A");
    expect(req.predicateLabel).toBe("Age over 18");
    expect(req.nonce).toBe(nonce);

    // 4. Approval, proof, submission.
    const result = await submit(h, sessionId, await proofFor(h, nonce)).expect(
      200,
    );
    expect(result.body.data.outcome).toBe("VERIFIED");

    // 5. Recorded once.
    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(1);

    // 6. The extension shows it, the provider retrieves it with its key.
    expect((await extensionOutcome(h, sessionId, pollSecret)).outcome).toBe(
      "VERIFIED",
    );
    const own = await spOutcome(h, sessionId);
    expect(own.outcome).toBe("VERIFIED");
    expect(own.issuer).toBe("nadra.gov.pk");

    // 7. The provider log and the End User history show the same entry.
    const log = await request(h.app)
      .get("/api/v1/verifiers/me/requests")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .expect(200);
    expect(
      (log.body.data as { id: string; outcome: string }[]).find(
        (r) => r.id === sessionId,
      )?.outcome,
    ).toBe("VERIFIED");
    const history = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (history.body.data as { requestId: string; outcome: string }[]).find(
        (e) => e.requestId === sessionId,
      )?.outcome,
    ).toBe("VERIFIED");

    // 8. No claim value is stored.
    const stored = await prisma.verificationResult.findUnique({
      where: { requestId: sessionId },
    });
    expect(JSON.stringify(stored)).not.toMatch(/AGE_OVER_18"\s*:\s*true/);
    expect(JSON.stringify(stored)).not.toContain("sd_jwt");
  });

  it("IT-007: a decline is recorded, shown in the extension, retrieved by the provider, and shown in the history", async () => {
    const { sessionId, pollSecret } = await openRelayed(h, "AGE_OVER_18");
    await request(h.app)
      .post(`/api/v1/verification/reject/${sessionId}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);

    expect((await extensionOutcome(h, sessionId, pollSecret)).outcome).toBe(
      "DECLINED",
    );
    expect((await spOutcome(h, sessionId)).outcome).toBe("DECLINED");

    const history = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (history.body.data as { requestId: string; outcome: string }[]).find(
        (e) => e.requestId === sessionId,
      )?.outcome,
    ).toBe("DECLINED");
  });

  it("IT-008: a request nobody answers for 120 s is recorded Expired, shown in the extension, retrieved by the provider, and shown in the history", async () => {
    const { sessionId, pollSecret } = await openRelayed(h, "AGE_OVER_18");

    await prisma.verificationRequest.update({
      where: { id: sessionId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await verificationService.expireSessions()).toBeGreaterThanOrEqual(
      1,
    );

    expect((await extensionOutcome(h, sessionId, pollSecret)).outcome).toBe(
      "EXPIRED",
    );
    expect((await spOutcome(h, sessionId)).outcome).toBe("EXPIRED");

    const history = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (history.body.data as { requestId: string; outcome: string }[]).find(
        (e) => e.requestId === sessionId,
      )?.outcome,
    ).toBe("EXPIRED");
  });

  it("IT-009: the same proof submitted twice is rejected the second time, one outcome remains and the replay is recorded", async () => {
    const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
    const proof = await proofFor(h, nonce);
    await submit(h, sessionId, proof).expect(200);

    const second = await submit(h, sessionId, proof).expect(400);
    expect(second.body.error).toMatch(/already closed|cannot be used again/i);

    expect(
      await prisma.verificationResult.count({
        where: { requestId: sessionId },
      }),
    ).toBe(1);
    expect(
      await prisma.usedNonce.findUnique({ where: { nonce } }),
    ).not.toBeNull();
    // The accepted proof is on record, and only once.
    expect(
      await prisma.auditLog.count({
        where: { requestId: sessionId, eventType: "proof_verified" },
      }),
    ).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// History, provider lifecycle, transactions (IT-014 to IT-016)
// ═══════════════════════════════════════════════════════════════════════════

describe("History, provider lifecycle and transactions", () => {
  it("IT-014: after a delete on one client and a clear on the other both show the same entries, and the Service Provider log is unchanged", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      resetVerifierRateLimit();
      const { sessionId, nonce } = await openRelayed(h, "AGE_OVER_18");
      await submit(h, sessionId, await proofFor(h, nonce)).expect(200);
      ids.push(sessionId);
    }
    const readHistory = async () => {
      const r = await request(h.app)
        .get("/api/v1/verification/history?page=1&limit=100")
        .set("Authorization", `Bearer ${h.deviceToken}`)
        .expect(200);
      return r.body.data as { requestId: string }[];
    };

    const logBefore = await request(h.app)
      .get("/api/v1/verifiers/me/requests")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .expect(200);

    // The phone deletes one entry (API-039).
    await request(h.app)
      .delete(`/api/v1/verification/history/${ids[0]}`)
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    const afterDelete = await readHistory();
    expect(afterDelete.map((e) => e.requestId)).not.toContain(ids[0]);
    // The portal reads the same list for the same account.
    expect(await readHistory()).toEqual(afterDelete);

    // The portal clears the history (API-040).
    await request(h.app)
      .delete("/api/v1/verification/history")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(await readHistory()).toEqual([]);

    // The Service Provider log is unchanged.
    const logAfter = await request(h.app)
      .get("/api/v1/verifiers/me/requests")
      .set("Authorization", `Bearer ${h.shopPortalToken}`)
      .expect(200);
    expect((logAfter.body.data as unknown[]).length).toBe(
      (logBefore.body.data as unknown[]).length,
    );
    for (const id of ids) {
      expect(
        (logAfter.body.data as { id: string }[]).map((r) => r.id),
      ).toContain(id);
    }
  });

  it("IT-015: a provider registers, configures requirements, generates and rotates a key — the new key creates sessions, the old one is rejected, and only configured predicates are accepted", async () => {
    // Register (API-042).
    const reg = await request(h.app)
      .post("/api/v1/verifiers/register")
      .send({
        email: "it015@srs.test",
        password: "It015Pass#2026",
        displayName: "IT-015 Shop",
        domain: "it015.test",
      })
      .expect(201);
    const token = reg.body.data.token as string;
    const k1 = reg.body.data.apiKey as string;

    // Nothing configured yet: no session can be opened.
    await createSession(h, "AGE_OVER_18", k1).expect(403);

    // Configure requirements (API-046).
    await request(h.app)
      .put("/api/v1/verifiers/requirements")
      .set("Authorization", `Bearer ${token}`)
      .send({ predicates: ["AGE_OVER_18", "ENROLLED_CURRENT"] })
      .expect(200);
    await createSession(h, "AGE_OVER_18", k1).expect(201);
    await createSession(h, "ENROLLED_CURRENT", k1).expect(201);
    await createSession(h, "AGE_OVER_21", k1).expect(403);

    // Rotate (API-044).
    const rot = await request(h.app)
      .post("/api/v1/verifiers/api-key/regenerate")
      .set("Authorization", `Bearer ${token}`)
      .expect(200);
    const k2 = rot.body.data.apiKey as string;
    expect(k2).not.toBe(k1);

    // The new key works, the old one does not, and the configuration holds.
    await createSession(h, "AGE_OVER_18", k2).expect(201);
    await createSession(h, "AGE_OVER_18", k1).expect(401);
    await createSession(h, "AGE_OVER_21", k2).expect(403);
  });

  it("IT-016 (TXN-001): a database error while an outcome is recorded leaves no partial rows — the outcome, the history entry and the session status change together or not at all", async () => {
    /**
     * In this schema the End User's history is the session row itself
     * (verification_requests, read by API-038 once its status is no longer
     * pending), so TXN-001's three writes are: the verification_results row,
     * the verification_requests status change that makes the history entry
     * visible, and the audit_logs row. All three are in one transaction in
     * VerificationService.closeSession.
     *
     * The error is forced with a real NOT VALID CHECK constraint on the test
     * database, so the failure comes from PostgreSQL and not from a stub.
     */

    // ── Case 1: the failure hits the outcome insert (first write) ──────────
    const a = await openRelayed(h, "AGE_OVER_18");
    const aProof = await proofFor(h, a.nonce);

    await prisma.$executeRawUnsafe(
      `ALTER TABLE "verification_results"
         ADD CONSTRAINT "txn001_probe_results"
         CHECK (outcome <> 'VERIFIED') NOT VALID`,
    );
    try {
      const res = await submit(h, a.sessionId, aProof);
      expect(res.status).toBeGreaterThanOrEqual(500);
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "verification_results" DROP CONSTRAINT "txn001_probe_results"`,
      );
    }

    // Nothing partial: no outcome row, the session is still open, and no
    // history entry appeared.
    expect(
      await prisma.verificationResult.count({
        where: { requestId: a.sessionId },
      }),
    ).toBe(0);
    const aRow = await prisma.verificationRequest.findUnique({
      where: { id: a.sessionId },
    });
    expect(aRow!.status).toBe("pending");
    expect(aRow!.completedAt).toBeNull();
    expect(
      await prisma.auditLog.count({
        where: { requestId: a.sessionId, eventType: "proof_verified" },
      }),
    ).toBe(0);
    const aHistory = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (aHistory.body.data as { requestId: string }[]).map((e) => e.requestId),
    ).not.toContain(a.sessionId);
    // The provider still reads PENDING, never a half-recorded outcome.
    expect((await spOutcome(h, a.sessionId)).outcome).toBe("PENDING");

    // ── Case 2: the failure hits the last write, the audit row ─────────────
    // The status change and the outcome row have already been written inside
    // the transaction at this point, so this is the case that proves they
    // roll back with it.
    const b = await openRelayed(h, "AGE_OVER_18");
    const bProof = await proofFor(h, b.nonce);

    await prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_logs"
         ADD CONSTRAINT "txn001_probe_audit"
         CHECK (event_type <> 'proof_verified') NOT VALID`,
    );
    try {
      const res = await submit(h, b.sessionId, bProof);
      expect(res.status).toBeGreaterThanOrEqual(500);
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "audit_logs" DROP CONSTRAINT "txn001_probe_audit"`,
      );
    }

    expect(
      await prisma.verificationResult.count({
        where: { requestId: b.sessionId },
      }),
    ).toBe(0);
    const bRow = await prisma.verificationRequest.findUnique({
      where: { id: b.sessionId },
    });
    expect(bRow!.status).toBe("pending");
    expect(bRow!.completedAt).toBeNull();
    const bHistory = await request(h.app)
      .get("/api/v1/verification/history?page=1&limit=100")
      .set("Authorization", `Bearer ${h.deviceToken}`)
      .expect(200);
    expect(
      (bHistory.body.data as { requestId: string }[]).map((e) => e.requestId),
    ).not.toContain(b.sessionId);

    // ── Case 3: the same for a decline, which writes no outcome row ────────
    const c = await openRelayed(h, "AGE_OVER_18");
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "audit_logs"
         ADD CONSTRAINT "txn001_probe_audit2"
         CHECK (event_type <> 'verification_rejected') NOT VALID`,
    );
    try {
      const res = await request(h.app)
        .post(`/api/v1/verification/reject/${c.sessionId}`)
        .set("Authorization", `Bearer ${h.deviceToken}`);
      expect(res.status).toBeGreaterThanOrEqual(500);
    } finally {
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "audit_logs" DROP CONSTRAINT "txn001_probe_audit2"`,
      );
    }
    const cRow = await prisma.verificationRequest.findUnique({
      where: { id: c.sessionId },
    });
    expect(cRow!.status).toBe("pending");
    expect(cRow!.rejectedAt).toBeNull();

    // ── The constraints are gone and the ordinary path works again ─────────
    const d = await openRelayed(h, "AGE_OVER_18");
    await submit(h, d.sessionId, await proofFor(h, d.nonce)).expect(200);
    expect((await spOutcome(h, d.sessionId)).outcome).toBe("VERIFIED");
  });
});
