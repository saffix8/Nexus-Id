// Authored by Hussain Abdullah
// services/backend/src/services/revocation.service.ts
//
// The revocation registry (ADR-006). Three sources write to it:
//   ISSUER_REQUEST   — FR-017, ALG-008 AcceptIssuerRevocation (API-041)
//   ATTRIBUTE_UPDATE — FR-013, credential invalidation (API-016)
//   ACCOUNT_RECOVERY — FR-037, the old device key (BR-007)
// and ALG-002 VerifyProof reads it on every proof (NFR-013).
//
// Entries are append-only. There is no update or delete path here, and a
// database trigger refuses both (BR-019, CST-009). Nothing in this file stores
// or logs a claim value, a name or an email (BR-015, NFR-010).

import {
  createHash,
  createPublicKey,
  createVerify,
  type webcrypto,
} from "crypto";

type JsonWebKey = webcrypto.JsonWebKey;
import {
  Prisma,
  RevocationSource,
  RevocationSubjectType,
} from "@prisma/client";
import prisma from "../lib/prisma.js";
import { notificationService } from "./notification.service.js";

// ─── Errors ──────────────────────────────────────────────────────────────────

export type RevocationErrorCode =
  | "UNKNOWN_ISSUER"
  | "INVALID_SIGNATURE"
  | "NOT_ISSUED_BY_SENDER"
  | "NOT_FOUND"
  | "FORBIDDEN";

export class RevocationError extends Error {
  constructor(
    message: string,
    public readonly code: RevocationErrorCode,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "RevocationError";
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

export interface IssuerRevocationRequest {
  /** The exact bytes the issuer signed (IF-008). */
  rawBody: Buffer;
  /** Base64 RSA-SHA256 signature from the X-Issuer-Signature header. */
  signature: string | undefined;
  /** The body after Zod validation at the route. */
  body: { issuer_code: string; credential_id: string };
}

export interface IssuerRevocationResult {
  credential_id: string;
  status: "REVOKED";
}

export interface RevocationStatusItem {
  credential_id: string;
  revoked_at: string;
}

/** Server-defined reason codes. A client never supplies free text (BR-015). */
const REASON: Record<RevocationSource, string> = {
  ISSUER_REQUEST: "ISSUER_REVOKED",
  ATTRIBUTE_UPDATE: "ATTRIBUTE_UPDATED",
  ACCOUNT_RECOVERY: "DEVICE_KEY_REPLACED",
};

const AUDIT_ADDED = "revocation_added";
const AUDIT_REJECTED = "revocation_rejected";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Registry ID of a device key: SHA-256 hex of its SPKI DER encoding. Accepts a
 * PEM (as registered by the device) or a JWK (the `cnf.jwk` inside an SD-JWT),
 * so the same key always gives the same ID whatever form it arrives in.
 * Returns null for anything that is not a public key.
 */
export function deviceKeyId(key: string | JsonWebKey): string | null {
  try {
    const keyObject =
      typeof key === "string"
        ? createPublicKey(key)
        : createPublicKey({ key, format: "jwk" });
    const der = keyObject.export({ type: "spki", format: "der" });
    return createHash("sha256").update(der).digest("hex");
  } catch {
    return null;
  }
}

function verifyIssuerSignature(
  rawBody: Buffer,
  signature: string,
  publicKeyPem: string,
): boolean {
  try {
    const verifier = createVerify("RSA-SHA256");
    verifier.update(rawBody);
    return verifier.verify(publicKeyPem, signature, "base64");
  } catch {
    // Malformed key or signature encoding — treated as a bad signature.
    return false;
  }
}

function credentialDisplayName(
  issuerName: string,
  credentialType: string,
): string {
  return `${issuerName} ${credentialType} credential`;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export class RevocationService {
  /**
   * ALG-008 AcceptIssuerRevocation (FR-017, API-041, SEC-009).
   * Order: issuer registered and active → signature over the raw body → the
   * issuer signed the named credential → add the entry. Every rejection is
   * audited. A repeated request returns ACCEPTED and adds nothing (TXN-005).
   */
  async acceptIssuerRevocation(
    req: IssuerRevocationRequest,
  ): Promise<IssuerRevocationResult> {
    const { issuer_code, credential_id } = req.body;

    const issuer = await prisma.issuerRegistry.findUnique({
      where: { issuerId: issuer_code },
      select: { issuerId: true, publicKey: true, active: true },
    });
    if (!issuer || !issuer.active) {
      return this.reject("UNKNOWN_ISSUER", 401, issuer_code, credential_id);
    }

    if (
      !req.signature ||
      !verifyIssuerSignature(req.rawBody, req.signature, issuer.publicKey)
    ) {
      return this.reject("INVALID_SIGNATURE", 401, issuer_code, credential_id);
    }

    const credential = await prisma.credential.findUnique({
      where: { credentialJti: credential_id },
      select: {
        issuerDid: true,
        issuerName: true,
        credentialType: true,
        user: { select: { pushToken: true, notifyCredentialRevoked: true } },
      },
    });
    if (!credential || credential.issuerDid !== issuer.issuerId) {
      return this.reject(
        "NOT_ISSUED_BY_SENDER",
        403,
        issuer_code,
        credential_id,
      );
    }

    const { inserted, revokedAt } = await this.addCredentialEntry(
      credential_id,
      RevocationSource.ISSUER_REQUEST,
      issuer.issuerId,
    );

    // FR-018 / NFR-020. A failed push is logged and never undoes the
    // revocation (ERR-005); the wallet catches up through API-015.
    if (
      inserted &&
      credential.user.pushToken &&
      credential.user.notifyCredentialRevoked
    ) {
      try {
        const sent = await notificationService.sendCredentialRevoked({
          push_token: credential.user.pushToken,
          credential_id,
          revoked_at: revokedAt.toISOString(),
          credential_name: credentialDisplayName(
            credential.issuerName,
            credential.credentialType,
          ),
        });
        if (!sent.success) {
          console.warn(
            `[revocation] push for ${credential_id} not delivered: ${sent.error ?? "unknown"}`,
          );
        }
      } catch (err) {
        console.warn(
          `[revocation] push for ${credential_id} failed:`,
          err instanceof Error ? err.message : err,
        );
      }
    }

    return { credential_id, status: "REVOKED" };
  }

  /**
   * FR-013 / API-016 — the End User updated the attribute behind a credential,
   * so the credential is invalidated. Only its owner may do this. Repeating
   * the call returns the original time (TXN-005).
   */
  async invalidateOnAttributeUpdate(
    userId: string,
    credentialId: string,
  ): Promise<{ revoked_at: string }> {
    const credential = await prisma.credential.findUnique({
      where: { credentialJti: credentialId },
      select: { userId: true },
    });
    if (!credential) {
      throw new RevocationError("Credential not found", "NOT_FOUND", 404);
    }
    if (credential.userId !== userId) {
      throw new RevocationError(
        "Not the owner of this credential",
        "FORBIDDEN",
        403,
      );
    }

    const { revokedAt } = await this.addCredentialEntry(
      credentialId,
      RevocationSource.ATTRIBUTE_UPDATE,
      null,
    );
    return { revoked_at: revokedAt.toISOString() };
  }

  /**
   * FR-037 / BR-007 — account recovery replaced this device key. Proofs bound
   * to it are rejected from now on (NFR-013, SEC-005).
   */
  async revokeDeviceKey(
    publicKey: string,
    tx?: Prisma.TransactionClient,
  ): Promise<{ revoked_at: string }> {
    const subjectId = deviceKeyId(publicKey);
    if (!subjectId) {
      throw new RevocationError("Not a valid public key", "NOT_FOUND", 404);
    }
    const { revokedAt } = await this.addEntry(
      {
        subjectType: RevocationSubjectType.DEVICE_KEY,
        subjectId,
        source: RevocationSource.ACCOUNT_RECOVERY,
        issuerId: null,
      },
      tx,
    );
    return { revoked_at: revokedAt.toISOString() };
  }

  /** ALG-007 / UT-028 — is this device key in the registry? */
  async isDeviceKeyRevoked(publicKey: string | null | undefined): Promise<boolean> {
    if (!publicKey) return false;
    return this.isRevoked({ credentialId: null, deviceKeys: [publicKey] });
  }

  /** API-015 / ALG-004 — the revoked credentials among the given IDs. */
  async revocationStatus(
    credentialIds: string[],
  ): Promise<RevocationStatusItem[]> {
    if (credentialIds.length === 0) return [];
    const rows = await prisma.revocationEntry.findMany({
      where: {
        subjectType: RevocationSubjectType.CREDENTIAL,
        subjectId: { in: credentialIds },
      },
      select: { subjectId: true, createdAt: true },
    });
    return rows.map((r) => ({
      credential_id: r.subjectId,
      revoked_at: r.createdAt.toISOString(),
    }));
  }

  /**
   * ALG-002 step 41 — is the credential, or any of the device keys the proof
   * is bound to, in the registry? One indexed lookup (NFR-013).
   */
  async isRevoked(params: {
    credentialId: string | null;
    deviceKeys: Array<string | JsonWebKey | null | undefined>;
  }): Promise<boolean> {
    const or: Prisma.RevocationEntryWhereInput[] = [];
    if (params.credentialId) {
      or.push({
        subjectType: RevocationSubjectType.CREDENTIAL,
        subjectId: params.credentialId,
      });
    }
    const keyIds = new Set<string>();
    for (const key of params.deviceKeys) {
      const id = key ? deviceKeyId(key) : null;
      if (id) keyIds.add(id);
    }
    if (keyIds.size > 0) {
      or.push({
        subjectType: RevocationSubjectType.DEVICE_KEY,
        subjectId: { in: [...keyIds] },
      });
    }
    if (or.length === 0) return false;

    const hit = await prisma.revocationEntry.findFirst({
      where: { OR: or },
      select: { id: true },
    });
    return hit !== null;
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private addCredentialEntry(
    credentialId: string,
    source: RevocationSource,
    issuerId: string | null,
  ): Promise<{ inserted: boolean; revokedAt: Date }> {
    return this.addEntry({
      subjectType: RevocationSubjectType.CREDENTIAL,
      subjectId: credentialId,
      source,
      issuerId,
    });
  }

  /**
   * Inserts the entry unless one exists for the subject (ON CONFLICT DO
   * NOTHING, so two racing requests add one row). When a row is added, the
   * credential's display copy is updated and the audit record is written in
   * the same transaction — the caller's, when one is given (FR-037 revokes
   * the device key inside the recovery transaction).
   */
  private async addEntry(
    entry: {
      subjectType: RevocationSubjectType;
      subjectId: string;
      source: RevocationSource;
      issuerId: string | null;
    },
    outerTx?: Prisma.TransactionClient,
  ): Promise<{ inserted: boolean; revokedAt: Date }> {
    const reason = REASON[entry.source];

    const run = async (tx: Prisma.TransactionClient) => {
      const { count } = await tx.revocationEntry.createMany({
        data: [{ ...entry, reason }],
        skipDuplicates: true,
      });
      const row = await tx.revocationEntry.findUniqueOrThrow({
        where: {
          subjectType_subjectId: {
            subjectType: entry.subjectType,
            subjectId: entry.subjectId,
          },
        },
        select: { createdAt: true },
      });
      const inserted = count === 1;

      if (inserted) {
        if (entry.subjectType === RevocationSubjectType.CREDENTIAL) {
          // Display copy for the credential list. The registry stays the
          // source of truth for verification.
          await tx.credential.updateMany({
            where: {
              credentialJti: entry.subjectId,
              status: { not: "revoked" },
            },
            data: {
              status: "revoked",
              revokedAt: row.createdAt,
              revocationReason: reason,
            },
          });
        }
        await tx.auditLog.create({
          data: {
            eventType: AUDIT_ADDED,
            metadata: {
              subject_type: entry.subjectType,
              subject_id: entry.subjectId,
              source: entry.source,
              issuer_id: entry.issuerId,
              reason,
            },
          },
        });
      }

      return { inserted, revokedAt: row.createdAt };
    };
    return outerTx ? run(outerTx) : prisma.$transaction(run);
  }

  /** ALG-008.1 — audit the rejection (SEC-009), warn, and throw. */
  private async reject(
    code: "UNKNOWN_ISSUER" | "INVALID_SIGNATURE" | "NOT_ISSUED_BY_SENDER",
    statusCode: number,
    issuerCode: string,
    credentialId: string,
  ): Promise<never> {
    console.warn(
      `[revocation] rejected ${code} (issuer_code=${issuerCode}, credential_id=${credentialId})`,
    );
    await prisma.auditLog.create({
      data: {
        eventType: AUDIT_REJECTED,
        metadata: {
          code,
          issuer_code: issuerCode,
          credential_id: credentialId,
        },
      },
    });
    const messages: Record<typeof code, string> = {
      UNKNOWN_ISSUER: "Issuer is not registered or is inactive",
      INVALID_SIGNATURE: "Issuer signature is missing or invalid",
      NOT_ISSUED_BY_SENDER:
        "The credential was not issued by the requesting issuer",
    };
    throw new RevocationError(messages[code], code, statusCode);
  }
}

export const revocationService = new RevocationService();
