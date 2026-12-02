// Authored by Hussain Abdullah
// services/backend/src/services/recovery.service.ts
//
// FR-037 Account Recovery via Re-Issuance (UC-007, SCR-016, Fig. 4.9,
// BR-007, BR-024, ALG-007; API-028, API-029).
//
//   1. Portal   API-018 email + password → portal JWT (amr "pwd")
//   2. Portal → issuer (IF-001, never via this server) re-verification
//   3. Issuer   returns a signed confirmation (API-011, @nexusid/sd-jwt/recovery)
//   4. Portal   API-028 confirm(confirmations) — this file verifies each one
//               against the issuer public key registry, then in ONE transaction
//               revokes the previous device key (BR-007), ends every existing
//               session, and creates the single-use recovery QR (BR-002/022)
//   5. Portal   shows the QR; polls API-024 (qr-challenge.service.ts)
//   6. Phone    API-029 registerDevice — new Keystore key, public half only,
//               signature over the code (ALG-007)
//   7. Phone → issuer: confirmation + new public key → new credentials
//   8. Phone    API-014 registers them; onCredentialRegistered completes the
//               recovery, audits it and sends the confirmation email
//
// Any failure before step 4's transaction commits leaves the account exactly
// as it was (UC-007 5.E1, BRT-026, BRT-027). Nothing here stores or logs a
// claim value, an email address or a password (BR-015, NFR-010): audit
// records carry account, recovery and confirmation IDs, issuers and
// categories only.

import { Prisma } from "@prisma/client";
import {
  peekRecoveryConfirmationIssuer,
  verifyRecoveryConfirmation,
  RecoveryConfirmationError,
  type RecoveryConfirmationClaims,
} from "@nexusid/sd-jwt/recovery";
import prisma from "../lib/prisma.js";
import { verifyDeviceSignature } from "../lib/device-signature.js";
import { issueToken } from "../controllers/web-auth.controller.js";
import { deviceKeyId, revocationService } from "./revocation.service.js";
import {
  QR_VALIDITY_MS,
  buildQrPayload,
  challengeState,
  qrChallengeSigningInput,
  randomToken,
  sha256,
} from "./qr-challenge.service.js";
import { emailService } from "./email.service.js";

// ─── Errors ──────────────────────────────────────────────────────────────────

export type RecoveryErrorCode =
  | "PASSWORD_LOGIN_REQUIRED"
  | "INVALID_CONFIRMATION"
  | "MISSING_CONFIRMATION"
  | "CONFIRMATION_USED"
  | "INVALID_CODE"
  | "CODE_USED"
  | "CODE_EXPIRED"
  | "INVALID_SIGNATURE"
  | "DEVICE_REVOKED"
  | "INVALID_KEY";

export class RecoveryError extends Error {
  constructor(
    message: string,
    public readonly code: RecoveryErrorCode,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "RecoveryError";
  }
}

// ─── Constants ───────────────────────────────────────────────────────────────

/**
 * Categories re-issued through recovery: those whose issuer takes attribute
 * values the portal can send directly (IF-001). Employment comes from LinkedIn
 * OAuth, so an employment credential is added again on the new phone through
 * the normal LinkedIn flow; it is not a precondition of recovery.
 */
export const RECOVERABLE_CATEGORIES = [
  "identity",
  "education",
  "enrollment",
] as const;
const RECOVERABLE: ReadonlySet<string> = new Set(RECOVERABLE_CATEGORIES);

/** API-018 sign-in must be recent: recovery is a sensitive step (SEC-013). */
const PASSWORD_LOGIN_MAX_AGE_S = 15 * 60;

/** Display reason on the old credential rows (the registry holds the key). */
const OLD_CREDENTIAL_REASON = "DEVICE_KEY_REPLACED";

const AUDIT = {
  denied: "account_recovery_denied",
  confirmed: "account_recovery_confirmed",
  deviceRegistered: "recovery_device_registered",
  completed: "account_recovery_completed",
} as const;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface StoredConfirmation {
  issuer_id: string;
  category: string;
  confirmation_id: string;
  /** The signed JWS. No claim values (see @nexusid/sd-jwt/recovery). */
  confirmation: string;
  expires_at: string;
}

export interface ConfirmResult {
  recovery_challenge: {
    challengeId: string;
    code: string;
    pollToken: string;
    expiresAt: string;
    qrPayload: string;
  };
  expires_at: string;
  categories: string[];
  previous_device_revoked: boolean;
}

export interface RegisterDeviceResult {
  device_id: string;
  user_id: string;
  token: string;
  expires_at: string;
  /** Handed to the issuers with the new public key (UC-007 step 9). */
  confirmations: StoredConfirmation[];
  categories: string[];
}

export interface RecoverySession {
  sub: string;
  amr?: unknown;
  iat?: unknown;
}

// ─── Service ─────────────────────────────────────────────────────────────────

class RecoveryService {
  /**
   * The categories this account must re-verify (BR-024): every recoverable
   * category it holds a live credential in, with the issuer that signed it
   * (BR-013 — the same issuer must confirm).
   */
  async requiredCategories(
    userId: string,
  ): Promise<Array<{ category: string; issuer_id: string }>> {
    const rows = await prisma.credential.findMany({
      where: {
        userId,
        status: { not: "revoked" },
        expiresAt: { gt: new Date() },
        credentialType: { in: [...RECOVERABLE_CATEGORIES] },
      },
      select: { credentialType: true, issuerDid: true },
      orderBy: { createdAt: "asc" },
    });
    const byCategory = new Map<string, string>();
    for (const r of rows) {
      if (!byCategory.has(r.credentialType)) {
        byCategory.set(r.credentialType, r.issuerDid);
      }
    }
    return [...byCategory].map(([category, issuer_id]) => ({
      category,
      issuer_id,
    }));
  }

  /** API-028 — FR-037 AC1, AC2, AC3; BR-007, BR-024; UC-007 steps 6–8. */
  async confirm(
    session: RecoverySession,
    confirmations: string[],
  ): Promise<ConfirmResult> {
    const userId = session.sub;
    try {
      return await this.confirmOrThrow(session, confirmations);
    } catch (err) {
      if (err instanceof RecoveryError) {
        // SEC-013 — every attempt is audited. Account unchanged (5.E1).
        await prisma.auditLog.create({
          data: {
            eventType: AUDIT.denied,
            metadata: { user_id: userId, code: err.code, step: "confirm" },
          },
        });
      }
      throw err;
    }
  }

  private async confirmOrThrow(
    session: RecoverySession,
    confirmations: string[],
  ): Promise<ConfirmResult> {
    const userId = session.sub;

    // BR-024 — this step needs a fresh email + password sign-in (API-018),
    // not a QR sign-in made with the phone that may be the lost one.
    const nowS = Math.floor(Date.now() / 1000);
    if (
      session.amr !== "pwd" ||
      typeof session.iat !== "number" ||
      nowS - session.iat > PASSWORD_LOGIN_MAX_AGE_S
    ) {
      throw new RecoveryError(
        "Sign in with your email and password to recover your account.",
        "PASSWORD_LOGIN_REQUIRED",
        401,
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, publicKey: true },
    });
    if (!user?.passwordHash) {
      throw new RecoveryError(
        "Sign in with your email and password to recover your account.",
        "PASSWORD_LOGIN_REQUIRED",
        401,
      );
    }

    // ── Verify every confirmation (step 7) ──
    const verified: Array<{ claims: RecoveryConfirmationClaims; jws: string }> =
      [];
    const seen = new Set<string>();
    for (const jws of confirmations) {
      const claims = await this.verifyOne(jws, userId);
      if (seen.has(claims.jti)) {
        throw new RecoveryError(
          "The same confirmation was sent twice.",
          "INVALID_CONFIRMATION",
          400,
        );
      }
      seen.add(claims.jti);
      verified.push({ claims, jws });
    }

    // BR-024 — at least one issuer, and every held category, confirmed by the
    // issuer that signed that category's credential.
    const required = await this.requiredCategories(userId);
    const missing = required.filter(
      (r) =>
        !verified.some(
          (v) =>
            v.claims.category === r.category && v.claims.iss === r.issuer_id,
        ),
    );
    if (verified.length === 0 || missing.length > 0) {
      throw new RecoveryError(
        missing.length > 0
          ? `Re-verify with the issuer of each credential you hold. Missing: ${missing
              .map((m) => m.category)
              .join(", ")}.`
          : "Re-verify with at least one issuer.",
        "MISSING_CONFIRMATION",
        422,
      );
    }

    // A confirmation that already completed a recovery cannot do it again.
    const jtis = verified.map((v) => v.claims.jti);
    const reused = await prisma.accountRecovery.findFirst({
      where: {
        status: { in: ["redeemed", "completed"] },
        confirmationIds: { hasSome: jtis },
      },
      select: { id: true },
    });
    if (reused) {
      throw new RecoveryError(
        "This confirmation was already used. Re-verify with the issuer.",
        "CONFIRMATION_USED",
        409,
      );
    }

    // ── Commit (step 7 continued, step 8 QR) ──
    const categories = [
      ...new Set(
        verified
          .map((v) => v.claims.category as string)
          .filter((c) => RECOVERABLE.has(c)),
      ),
    ];
    const stored: StoredConfirmation[] = verified.map((v) => ({
      issuer_id: v.claims.iss,
      category: v.claims.category,
      confirmation_id: v.claims.jti,
      confirmation: v.jws,
      expires_at: new Date(v.claims.exp * 1000).toISOString(),
    }));
    const code = randomToken();
    const pollToken = randomToken();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + QR_VALIDITY_MS);

    const { recoveryId, previousRevoked } = await prisma.$transaction(
      async (tx) => {
        // A newer code replaces any earlier one still waiting.
        await tx.accountRecovery.updateMany({
          where: { userId, status: "pending" },
          data: { status: "superseded" },
        });

        // BR-007 — the previous device key joins the revocation registry.
        // From this commit on, proofs signed with it are REVOKED (ALG-002).
        let previousRevoked = false;
        if (user.publicKey && deviceKeyId(user.publicKey)) {
          await revocationService.revokeDeviceKey(user.publicKey, tx);
          previousRevoked = true;
        }

        // The lost phone loses its key, its push channel and every session
        // (SEC-005): bumping the epoch ends all JWTs issued before now.
        await tx.user.update({
          where: { id: userId },
          data: {
            publicKey: null,
            pushToken: null,
            deviceInfo: Prisma.DbNull,
            sessionEpoch: { increment: 1 },
          },
        });

        // Display copy: the old credentials are bound to the revoked key.
        await tx.credential.updateMany({
          where: { userId, status: { not: "revoked" } },
          data: {
            status: "revoked",
            revokedAt: now,
            revocationReason: OLD_CREDENTIAL_REASON,
          },
        });

        const row = await tx.accountRecovery.create({
          data: {
            userId,
            codeHash: sha256(code),
            secretHash: sha256(pollToken),
            categories,
            confirmations: stored as unknown as Prisma.InputJsonValue,
            confirmationIds: jtis,
            expiresAt,
          },
          select: { id: true },
        });

        await tx.auditLog.create({
          data: {
            eventType: AUDIT.confirmed,
            metadata: {
              user_id: userId,
              recovery_id: row.id,
              issuers: verified.map((v) => v.claims.iss),
              categories,
              confirmation_ids: jtis,
              previous_device_revoked: previousRevoked,
            },
          },
        });

        return { recoveryId: row.id, previousRevoked };
      },
    );

    return {
      recovery_challenge: {
        challengeId: recoveryId,
        code,
        pollToken,
        expiresAt: expiresAt.toISOString(),
        qrPayload: buildQrPayload("RECOVERY", recoveryId, code),
      },
      expires_at: expiresAt.toISOString(),
      categories,
      previous_device_revoked: previousRevoked,
    };
  }

  /** Signature against the registry key, issuer active, bound to this account. */
  private async verifyOne(
    jws: string,
    userId: string,
  ): Promise<RecoveryConfirmationClaims> {
    const iss = peekRecoveryConfirmationIssuer(jws);
    const issuer = iss
      ? await prisma.issuerRegistry.findUnique({
          where: { issuerId: iss },
          select: { issuerId: true, publicKey: true, active: true },
        })
      : null;
    if (!issuer || !issuer.active) {
      throw new RecoveryError(
        "The confirmation is not from a registered issuer.",
        "INVALID_CONFIRMATION",
        400,
      );
    }

    let claims: RecoveryConfirmationClaims;
    try {
      claims = await verifyRecoveryConfirmation(jws, issuer.publicKey, {
        issuerDID: issuer.issuerId,
      });
    } catch (err) {
      throw new RecoveryError(
        err instanceof RecoveryConfirmationError
          ? err.message
          : "The confirmation could not be verified.",
        "INVALID_CONFIRMATION",
        400,
      );
    }

    if (claims.sub !== userId) {
      throw new RecoveryError(
        "The confirmation is for a different account.",
        "INVALID_CONFIRMATION",
        400,
      );
    }
    return claims;
  }

  /**
   * API-029 — the new phone registers its key with the single-use recovery
   * code (FR-037 AC4; BR-002; ALG-007: the new key signs the code).
   */
  async registerDevice(params: {
    challenge: string;
    publicKey: string;
    signature: string;
    pushToken: string;
    deviceInfo: Record<string, unknown>;
  }): Promise<RegisterDeviceResult> {
    const { challenge, publicKey, signature, pushToken, deviceInfo } = params;

    if (!deviceKeyId(publicKey)) {
      throw new RecoveryError(
        "public_key is not a valid public key",
        "INVALID_KEY",
        422,
      );
    }

    const row = await prisma.accountRecovery.findUnique({
      where: { codeHash: sha256(challenge) },
    });
    if (!row) {
      throw new RecoveryError(
        "This recovery code is not valid.",
        "INVALID_CODE",
        400,
      );
    }

    const deny = async (err: RecoveryError): Promise<never> => {
      await prisma.auditLog.create({
        data: {
          eventType: AUDIT.denied,
          metadata: {
            user_id: row.userId,
            recovery_id: row.id,
            code: err.code,
            step: "device",
          },
        },
      });
      throw err;
    };

    if (row.status === "superseded") {
      return deny(
        new RecoveryError(
          "A newer recovery code was shown. Scan the code on the screen now.",
          "CODE_EXPIRED",
          410,
        ),
      );
    }
    const state = challengeState(row);
    if (state === "REDEEMED") {
      return deny(
        new RecoveryError(
          "This recovery code was already used.",
          "CODE_USED",
          409,
        ),
      );
    }
    if (state === "EXPIRED") {
      return deny(
        new RecoveryError(
          "This recovery code has expired. Ask the recovery page for a new one.",
          "CODE_EXPIRED",
          410,
        ),
      );
    }

    // ALG-007 — the key being registered signed this code.
    if (
      !verifyDeviceSignature(
        publicKey,
        qrChallengeSigningInput("RECOVERY", row.id, challenge),
        signature,
      )
    ) {
      return deny(
        new RecoveryError(
          "The signature does not match the new device key.",
          "INVALID_SIGNATURE",
          401,
        ),
      );
    }
    // BR-007 — a revoked key (e.g. the lost phone's) can never come back.
    if (await revocationService.isDeviceKeyRevoked(publicKey)) {
      return deny(
        new RecoveryError(
          "This device key has been revoked.",
          "DEVICE_REVOKED",
          403,
        ),
      );
    }

    const redeemedAt = new Date();
    const user = await prisma.$transaction(async (tx) => {
      // Conditional: two scans of the same code cannot both succeed.
      const claimed = await tx.accountRecovery.updateMany({
        where: {
          id: row.id,
          status: "pending",
          expiresAt: { gt: redeemedAt },
        },
        data: { status: "redeemed", redeemedAt },
      });
      if (claimed.count === 0) {
        throw new RecoveryError(
          "This recovery code was already used.",
          "CODE_USED",
          409,
        );
      }
      const updated = await tx.user.update({
        where: { id: row.userId },
        data: {
          publicKey,
          pushToken,
          deviceInfo: deviceInfo as Prisma.InputJsonValue,
        },
        select: { id: true, email: true, name: true, sessionEpoch: true },
      });
      await tx.auditLog.create({
        data: {
          eventType: AUDIT.deviceRegistered,
          metadata: { user_id: row.userId, recovery_id: row.id },
        },
      });
      return updated;
    });

    // Nothing to re-issue: recovery is complete once the phone is linked.
    if (row.categories.length === 0) await this.complete(row.id);

    const { token, expiresAt } = await issueToken(user, "device");
    return {
      device_id: user.id,
      user_id: user.id,
      token,
      expires_at: expiresAt.toISOString(),
      confirmations: row.confirmations as unknown as StoredConfirmation[],
      categories: row.categories,
    };
  }

  /**
   * Called after API-014 registers a credential. When the new phone holds a
   * re-issued credential of every recovered category, the recovery is
   * complete (FR-037 AC5, UC-007 step 10).
   */
  async onCredentialRegistered(userId: string): Promise<void> {
    const row = await prisma.accountRecovery.findFirst({
      where: { userId, status: "redeemed" },
      orderBy: { redeemedAt: "desc" },
    });
    if (!row?.redeemedAt) return;
    const done = await prisma.credential.findMany({
      where: {
        userId,
        createdAt: { gte: row.redeemedAt },
        credentialType: { in: row.categories },
      },
      select: { credentialType: true },
      distinct: ["credentialType"],
    });
    if (done.length >= row.categories.length) await this.complete(row.id);
  }

  /** Marks it complete once, audits it (metadata only) and sends the email. */
  private async complete(recoveryId: string): Promise<void> {
    const completedAt = new Date();
    const claimed = await prisma.accountRecovery.updateMany({
      where: { id: recoveryId, status: "redeemed" },
      data: { status: "completed", completedAt },
    });
    if (claimed.count === 0) return;

    const row = await prisma.accountRecovery.findUniqueOrThrow({
      where: { id: recoveryId },
      select: {
        userId: true,
        categories: true,
        user: { select: { email: true } },
      },
    });
    await prisma.auditLog.create({
      data: {
        eventType: AUDIT.completed,
        metadata: {
          user_id: row.userId,
          recovery_id: recoveryId,
          categories: row.categories,
        },
      },
    });

    if (!row.user.email) return;
    try {
      await emailService.send({
        to: row.user.email,
        userId: row.userId,
        subject: "Your NexusID account was recovered",
        text: [
          "Your NexusID account was recovered on a new phone at " +
            `${completedAt.toUTCString()}.`,
          "",
          "Your previous phone can no longer sign in or share proofs with NexusID.",
          "If you did not do this, contact NexusID support immediately.",
        ].join("\n"),
      });
    } catch (err) {
      // The recovery stands; a failed email is logged, not retried here.
      console.warn(
        `[recovery] confirmation email for account ${row.userId} not sent:`,
        err instanceof Error ? err.message : err,
      );
    }
  }
}

export const recoveryService = new RecoveryService();
