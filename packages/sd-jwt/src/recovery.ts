// Authored by Hussain Abdullah
/**
 * NexusID — account recovery confirmations (FR-037, UC-007, BR-024, API-011).
 *
 * After an End User re-verifies with a Credential Issuer, the issuer returns a
 * signed confirmation: a compact JWS (RS256, the issuer's credential signing
 * key) that says "issuer X confirmed the holder of account Y for category Z".
 * It carries no attribute or claim value, so it can pass through the backend
 * server (BR-015):
 *
 *   header  { alg: "RS256", typ: "nexusid-recovery+jwt", kid }
 *   payload { iss, sub: account ID, purpose: "ACCOUNT_RECOVERY", category,
 *             jti, iat, exp }
 *
 * The backend verifies it against the issuer public key registry (API-028);
 * the issuer verifies its own confirmation again before it signs new
 * credentials bound to the new device key (UC-007 step 9).
 *
 * RecoveryReissueStore is the issuer's short-lived, single-use memory of the
 * re-verified record, keyed by the confirmation `jti`, so re-issuance does not
 * need the attribute values a second time.
 */

import {
  SignJWT,
  compactVerify,
  decodeProtectedHeader,
  importPKCS8,
  importSPKI,
} from "jose";
import { v4 as uuidv4 } from "uuid";
import { createPublicKey } from "crypto";

export const RECOVERY_CONFIRMATION_TYP = "nexusid-recovery+jwt";
export const RECOVERY_PURPOSE = "ACCOUNT_RECOVERY";
/** A confirmation is usable for 10 minutes after re-verification. */
export const RECOVERY_CONFIRMATION_TTL_SECONDS = 10 * 60;
/** Clock skew tolerated on `iat`. */
const CLOCK_SKEW_SECONDS = 60;

export type RecoveryCategory =
  "identity" | "education" | "enrollment" | "employment";

const CATEGORIES: ReadonlySet<string> = new Set([
  "identity",
  "education",
  "enrollment",
  "employment",
]);

export interface RecoveryConfirmationClaims {
  /** Issuer DID, e.g. "nadra.gov.pk". */
  iss: string;
  /** The NexusID account being recovered. */
  sub: string;
  purpose: typeof RECOVERY_PURPOSE;
  category: RecoveryCategory;
  jti: string;
  iat: number;
  exp: number;
}

export type RecoveryConfirmationErrorCode =
  "MALFORMED" | "INVALID_SIGNATURE" | "WRONG_TYPE" | "WRONG_ISSUER" | "EXPIRED";

export class RecoveryConfirmationError extends Error {
  constructor(
    message: string,
    public readonly code: RecoveryConfirmationErrorCode,
  ) {
    super(message);
    this.name = "RecoveryConfirmationError";
  }
}

// ─── Issuer side ─────────────────────────────────────────────────────────────

export async function signRecoveryConfirmation(params: {
  issuerDID: string;
  keyId: string;
  issuerPrivateKey: string;
  accountId: string;
  category: RecoveryCategory;
  ttlSeconds?: number;
}): Promise<{ confirmation: string; claims: RecoveryConfirmationClaims }> {
  const key = await importPKCS8(params.issuerPrivateKey, "RS256");
  const iat = Math.floor(Date.now() / 1000);
  const claims: RecoveryConfirmationClaims = {
    iss: params.issuerDID,
    sub: params.accountId,
    purpose: RECOVERY_PURPOSE,
    category: params.category,
    jti: uuidv4(),
    iat,
    exp: iat + (params.ttlSeconds ?? RECOVERY_CONFIRMATION_TTL_SECONDS),
  };
  const confirmation = await new SignJWT({ ...claims })
    .setProtectedHeader({
      alg: "RS256",
      typ: RECOVERY_CONFIRMATION_TYP,
      kid: params.keyId,
    })
    .sign(key);
  return { confirmation, claims };
}

// ─── Verifier side (backend and issuer) ──────────────────────────────────────

/**
 * Reads `iss` without checking the signature, only to pick the registry key to
 * verify with. Never trust anything else from it.
 */
export function peekRecoveryConfirmationIssuer(token: string): string | null {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    return typeof json?.iss === "string" ? json.iss : null;
  } catch {
    return null;
  }
}

/**
 * Verifies a confirmation: RS256 signature by `issuerPublicKeyPem`, the
 * recovery `typ`, the expected issuer, the purpose, a known category and the
 * validity window. Throws RecoveryConfirmationError.
 */
export async function verifyRecoveryConfirmation(
  token: string,
  issuerPublicKeyPem: string,
  expect: { issuerDID: string; now?: number },
): Promise<RecoveryConfirmationClaims> {
  let header;
  try {
    header = decodeProtectedHeader(token);
  } catch {
    throw new RecoveryConfirmationError(
      "Not a signed confirmation",
      "MALFORMED",
    );
  }
  if (header.alg !== "RS256" || header.typ !== RECOVERY_CONFIRMATION_TYP) {
    throw new RecoveryConfirmationError(
      "Not an account recovery confirmation",
      "WRONG_TYPE",
    );
  }

  let payloadBytes: Uint8Array;
  try {
    const key = await importSPKI(issuerPublicKeyPem, "RS256");
    ({ payload: payloadBytes } = await compactVerify(token, key, {
      algorithms: ["RS256"],
    }));
  } catch {
    throw new RecoveryConfirmationError(
      "The confirmation signature does not verify against the issuer key",
      "INVALID_SIGNATURE",
    );
  }

  let p: Record<string, unknown>;
  try {
    p = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    throw new RecoveryConfirmationError("Unreadable confirmation", "MALFORMED");
  }

  if (
    typeof p.iss !== "string" ||
    typeof p.sub !== "string" ||
    typeof p.jti !== "string" ||
    typeof p.category !== "string" ||
    typeof p.iat !== "number" ||
    typeof p.exp !== "number"
  ) {
    throw new RecoveryConfirmationError("Incomplete confirmation", "MALFORMED");
  }
  if (p.purpose !== RECOVERY_PURPOSE || !CATEGORIES.has(p.category)) {
    throw new RecoveryConfirmationError(
      "Not an account recovery confirmation",
      "WRONG_TYPE",
    );
  }
  if (p.iss !== expect.issuerDID) {
    throw new RecoveryConfirmationError(
      "The confirmation was not issued by this issuer",
      "WRONG_ISSUER",
    );
  }
  const now = expect.now ?? Math.floor(Date.now() / 1000);
  if (p.exp <= now || p.iat > now + CLOCK_SKEW_SECONDS) {
    throw new RecoveryConfirmationError(
      "The confirmation has expired. Re-verify with the issuer.",
      "EXPIRED",
    );
  }

  return {
    iss: p.iss,
    sub: p.sub,
    purpose: RECOVERY_PURPOSE,
    category: p.category as RecoveryCategory,
    jti: p.jti,
    iat: p.iat,
    exp: p.exp,
  };
}

// ─── Issuer memory for re-issuance ───────────────────────────────────────────

/**
 * In-memory, single-use store of what an issuer re-verified, keyed by the
 * confirmation `jti`. Entries vanish at the confirmation's expiry. A process
 * restart forgets them, which only means the End User re-verifies again.
 */
export class RecoveryReissueStore<T> {
  private readonly entries = new Map<string, { value: T; expiresAt: number }>();

  put(jti: string, value: T, expSeconds: number): void {
    this.prune();
    this.entries.set(jti, { value, expiresAt: expSeconds * 1000 });
  }

  /** Returns the entry once and forgets it (single use). */
  take(jti: string): T | null {
    this.prune();
    const entry = this.entries.get(jti);
    if (!entry) return null;
    this.entries.delete(jti);
    return entry.value;
  }

  private prune(): void {
    const now = Date.now();
    for (const [jti, e] of this.entries) {
      if (e.expiresAt <= now) this.entries.delete(jti);
    }
  }
}

// ─── Issuer endpoint logic (API-011 /reverify and /reissue) ──────────────────

export type RecoveryIssuerErrorCode =
  | "INVALID_CONFIRMATION"
  | "CONFIRMATION_USED";

export class RecoveryIssuerError extends Error {
  constructor(
    message: string,
    public readonly code: RecoveryIssuerErrorCode,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = "RecoveryIssuerError";
  }
}

/**
 * What every issuer does for FR-037, independent of how it checks identity:
 *   confirm()  after its own re-verification succeeded: remember the record
 *              (single use, until expiry) and sign the confirmation;
 *   reissue()  check its own confirmation, take the record, and build a new
 *              credential bound to the new device key (UC-007 step 9).
 */
export class RecoveryIssuer<T> {
  private readonly store = new RecoveryReissueStore<T>();
  private publicKeyPem: string | null = null;

  constructor(
    private readonly opts: {
      issuerDID: string;
      keyId: string;
      category: RecoveryCategory;
      /** Read lazily so a missing key fails the request, not the import. */
      privateKey: () => string;
    },
  ) {}

  async confirm(
    accountId: string,
    record: T,
  ): Promise<{ confirmation: string; expires_at: string }> {
    const { confirmation, claims } = await signRecoveryConfirmation({
      issuerDID: this.opts.issuerDID,
      keyId: this.opts.keyId,
      issuerPrivateKey: this.opts.privateKey(),
      accountId,
      category: this.opts.category,
    });
    this.store.put(claims.jti, record, claims.exp);
    return {
      confirmation,
      expires_at: new Date(claims.exp * 1000).toISOString(),
    };
  }

  async reissue<C>(
    confirmation: string,
    build: (record: T) => Promise<C>,
  ): Promise<C> {
    let claims: RecoveryConfirmationClaims;
    try {
      claims = await verifyRecoveryConfirmation(confirmation, this.ownPublicKey(), {
        issuerDID: this.opts.issuerDID,
      });
    } catch (err) {
      throw new RecoveryIssuerError(
        err instanceof Error ? err.message : "Invalid confirmation",
        "INVALID_CONFIRMATION",
        401,
      );
    }
    if (claims.category !== this.opts.category) {
      throw new RecoveryIssuerError(
        "The confirmation is for another category",
        "INVALID_CONFIRMATION",
        401,
      );
    }
    const record = this.store.take(claims.jti);
    if (record === null) {
      throw new RecoveryIssuerError(
        "This confirmation was already used or has expired. Re-verify to recover again.",
        "CONFIRMATION_USED",
        409,
      );
    }
    return build(record);
  }

  private ownPublicKey(): string {
    if (!this.publicKeyPem) {
      this.publicKeyPem = createPublicKey(this.opts.privateKey())
        .export({ type: "spki", format: "pem" })
        .toString();
    }
    return this.publicKeyPem;
  }
}
