// Authored by Hussain Abdullah
/**
 * wallet-management.ts
 * MOD-1 / MOD-2 wallet management: national identity upload (FR-008), profile
 * editing (FR-009) and re-issuance after invalidation (FR-014).
 *
 * Platform-free on purpose (no React Native imports): every effect is injected,
 * so the same code runs on the phone (services/wallet-manager.ts wires it) and
 * in the tests that prove the data flow.
 *
 *   • Attribute values live only in the encrypted profile_attributes store and
 *     go only to the issuer of their category, over IF-001 (BR-010, BR-011).
 *   • The backend sees two calls from here: API-016 invalidate (a credential ID)
 *     through the FR-013 store action, and API-014 register (ID, issuer,
 *     category, expiry). Neither carries an attribute value.
 *   • Re-issuance goes to the issuer that signed the old credential (BR-013),
 *     binds to the same device key, and never restores the old credential.
 *   • Nothing here generates, reads or uses the device private key.
 */

import type { CredentialType, SDJWTCredential } from '@nexusid/types';
import {
  base64urlDecodeBytes,
  base64urlEncodeBytes,
  utf8Decode,
} from '../crypto/holder';
import { credentialJti, credentialStatus } from './wallet';
import {
  ISSUER_DID,
  isAttributeCategory,
  type AttributeCategory,
  type IssuancePrompts,
} from '../services/issuer.service';

// ─── Profile schema (SCR-005 / SCR-006) ──────────────────────────────────────

export interface ProfileField {
  field: string;
  label: string;
  /** Sent to the category's issuer at submission (FR-008 AC3). */
  sentToIssuer: boolean;
  /**
   * The issued credential depends on this value, so changing it invalidates
   * that credential (FR-009 AC2 → FR-013). The NADRA phone number only
   * receives the one-time code, so it does not.
   */
  underliesCredential: boolean;
  validate: (value: string) => string | null;
  placeholder?: string;
}

const required = (label: string) => (v: string) =>
  v.trim() ? null : `Enter your ${label.toLowerCase()}.`;

function isRealDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export const PROFILE_SCHEMA: Record<AttributeCategory, ProfileField[]> = {
  identity: [
    {
      field: 'full_name',
      label: 'Full name',
      sentToIssuer: false,
      underliesCredential: false,
      validate: v =>
        v.trim().length >= 2 && v.trim().length <= 100
          ? null
          : 'Enter your name as it appears on your CNIC.',
    },
    {
      field: 'cnic',
      label: 'CNIC',
      sentToIssuer: true,
      underliesCredential: true,
      placeholder: '12345-1234567-1',
      validate: v =>
        /^\d{5}-\d{7}-\d$/.test(v) ? null : 'Enter all 13 digits of your CNIC.',
    },
    {
      field: 'date_of_birth',
      label: 'Date of birth',
      sentToIssuer: false,
      underliesCredential: true,
      placeholder: 'YYYY-MM-DD',
      validate: v =>
        !isRealDate(v)
          ? 'Enter your date of birth as YYYY-MM-DD.'
          : Date.parse(`${v}T00:00:00Z`) > Date.now()
            ? 'Date of birth cannot be in the future.'
            : null,
    },
    {
      field: 'phone',
      label: 'Mobile number',
      sentToIssuer: true,
      underliesCredential: false,
      placeholder: '03001234567',
      validate: v =>
        /^(\+92|0)?3\d{9}$/.test(v)
          ? null
          : 'Enter a Pakistani mobile number, e.g. 03001234567.',
    },
  ],
  education: [
    {
      field: 'degree_number',
      label: 'Degree number',
      sentToIssuer: true,
      underliesCredential: true,
      placeholder: 'HEC-2023-001234',
      validate: v =>
        v.trim().length >= 3 && v.length <= 100
          ? null
          : 'Enter the degree number as printed on your degree.',
    },
    {
      field: 'university',
      label: 'University',
      sentToIssuer: true,
      underliesCredential: true,
      validate: required('University'),
    },
    {
      field: 'student_name',
      label: 'Name on degree',
      sentToIssuer: true,
      underliesCredential: true,
      validate: required('Name on degree'),
    },
  ],
  enrollment: [
    // The portal password is asked for at submission and never stored.
    {
      field: 'username',
      label: 'Portal username',
      sentToIssuer: true,
      underliesCredential: true,
      validate: required('Portal username'),
    },
  ],
};

/** Canonical form stored and sent (spaces/dashes out of the phone number). */
export function normalizeAttribute(
  category: AttributeCategory,
  field: string,
  value: string,
): string {
  if (category === 'identity' && field === 'phone')
    return value.replace(/[\s-]/g, '');
  return value.trim();
}

/** FR-009 AC3: inline message per invalid field; empty when everything is valid. */
export function validateAttributes(
  category: AttributeCategory,
  values: Record<string, string>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const schema = PROFILE_SCHEMA[category];
  for (const [field, raw] of Object.entries(values)) {
    const def = schema.find(f => f.field === field);
    if (!def) {
      errors[field] = 'Unknown field.';
      continue;
    }
    const msg = def.validate(normalizeAttribute(category, field, raw));
    if (msg) errors[field] = msg;
  }
  return errors;
}

// ─── Holder binding check (FR-014: same device key) ──────────────────────────

/** Minimal DER reader for an SPKI RSA public key → base64url n and e. */
function rsaFromSpkiPem(pem: string): { n: string; e: string } | null {
  try {
    const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const der = base64urlDecodeBytes(
      b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    );
    let p = 0;
    const len = (): number => {
      let l = der[p++];
      if (l & 0x80) {
        const k = l & 0x7f;
        l = 0;
        for (let i = 0; i < k; i++) l = (l << 8) | der[p++];
      }
      return l;
    };
    const expect = (tag: number) => {
      if (der[p++] !== tag) throw new Error('bad DER');
      return len();
    };
    expect(0x30); // SubjectPublicKeyInfo
    const algLen = expect(0x30); // AlgorithmIdentifier (skipped)
    p += algLen; // not `p += expect()`: that reads p before expect() moves it
    expect(0x03); // BIT STRING
    p++; // unused-bits byte
    expect(0x30); // RSAPublicKey
    const int = () => {
      let l = expect(0x02);
      while (l > 1 && der[p] === 0) {
        p++;
        l--;
      }
      const v = der.slice(p, p + l);
      p += l;
      return base64urlEncodeBytes(v);
    };
    const n = int();
    const e = int();
    return { n, e };
  } catch {
    return null;
  }
}

/** True when the credential's cnf.jwk is the RSA key in `publicKeyPem` (RFC 7800). */
export function boundToKey(
  credential: SDJWTCredential,
  publicKeyPem: string,
): boolean {
  const key = rsaFromSpkiPem(publicKeyPem);
  if (!key) return false;
  try {
    const payload = JSON.parse(
      utf8Decode(
        base64urlDecodeBytes(
          credential.sd_jwt.split('~')[0].split('.')[1] ?? '',
        ),
      ),
    ) as {
      cnf?: { jwk?: { n?: string; e?: string } };
    };
    const jwk = payload.cnf?.jwk;
    return !!jwk && jwk.n === key.n && jwk.e === key.e;
  } catch {
    return false;
  }
}

// ─── Manager ─────────────────────────────────────────────────────────────────

export interface StoredAttribute {
  category: string;
  field_name: string;
  value: string;
  updated_at: string;
}

export interface WalletManagerDeps {
  /** Encrypted profile_attributes store (storage.service.ts). */
  storage: () => Promise<{
    saveProfileAttributes(
      category: string,
      values: Record<string, string>,
    ): Promise<void>;
    getProfileAttributes(category?: string): Promise<StoredAttribute[]>;
  }>;
  /** The credentials store: its state and the FR-013 / FR-007 actions built in P2. */
  credentials: () => {
    credentials: SDJWTCredential[];
    revoked: ReadonlySet<string>;
    invalidateCredential(id: string): Promise<void>;
    addCredential(credential: SDJWTCredential): Promise<void>;
  };
  /** API-014: metadata only. */
  registerCredential(meta: {
    credential_id: string;
    issuer_id: string;
    category: string;
    expires_at: string;
  }): Promise<void>;
  /** IF-001 client. */
  issuer: {
    issue(
      category: AttributeCategory,
      attributes: Record<string, string>,
      publicKeyPem: string,
      prompts?: IssuancePrompts,
    ): Promise<SDJWTCredential>;
  };
  /** PEM of the device key in the Keystore (public half only). */
  devicePublicKey(): string | null;
  /** FR-015 in-app authentication (biometric or device PIN). */
  authenticate(prompt: string): Promise<{ ok: boolean; message?: string }>;
}

export class ProfileValidationError extends Error {
  constructor(readonly errors: Record<string, string>) {
    super(Object.values(errors)[0] ?? 'Some values are not valid.');
    this.name = 'ProfileValidationError';
  }
}

export class AuthenticationRequiredError extends Error {
  constructor(
    message = 'Authentication is required to view this information.',
  ) {
    super(message);
    this.name = 'AuthenticationRequiredError';
  }
}

export class ReissueError extends Error {
  constructor(
    message: string,
    readonly code:
      | 'NOT_FOUND'
      | 'NOT_INVALIDATED'
      | 'UNSUPPORTED'
      | 'NO_DEVICE_KEY'
      | 'MISSING_ATTRIBUTES'
      | 'WRONG_ISSUER'
      | 'WRONG_KEY',
  ) {
    super(message);
    this.name = 'ReissueError';
  }
}

export interface ProfileUpdateResult {
  /** Fields whose value changed and was saved. */
  saved: string[];
  /** Wallet IDs of credentials invalidated through FR-013. */
  invalidated: string[];
}

export interface IssuedResult {
  credential: SDJWTCredential;
  /** False when API-014 could not be reached; the credential is still stored. */
  registered: boolean;
}

export function createWalletManager(deps: WalletManagerDeps) {
  async function storedValues(
    category: AttributeCategory,
  ): Promise<Record<string, string>> {
    const rows = await (await deps.storage()).getProfileAttributes(category);
    return Object.fromEntries(rows.map(r => [r.field_name, r.value]));
  }

  /** Valid (not revoked, not expired) credentials of `category`. */
  function validCredentialsOf(category: CredentialType): SDJWTCredential[] {
    const { credentials, revoked } = deps.credentials();
    return credentials.filter(
      c => c.type === category && credentialStatus(c, revoked) === 'valid',
    );
  }

  /**
   * Stores a credential the issuer of `category` just issued, after checking it
   * came from that issuer and is bound to this device's key; then registers its
   * metadata (API-014).
   */
  async function acceptIssued(
    category: AttributeCategory,
    credential: SDJWTCredential,
    publicKeyPem: string,
  ): Promise<IssuedResult> {
    if (
      credential.issuer !== ISSUER_DID[category] ||
      credential.type !== category
    ) {
      throw new ReissueError(
        'The credential did not come from the issuer of this category.',
        'WRONG_ISSUER',
      );
    }
    if (!boundToKey(credential, publicKeyPem)) {
      throw new ReissueError(
        'The issued credential is not bound to this device key.',
        'WRONG_KEY',
      );
    }
    await deps.credentials().addCredential(credential); // encrypted at rest (NFR-016)
    const jti = credentialJti(credential);
    let registered = false;
    if (jti) {
      try {
        await deps.registerCredential({
          credential_id: jti,
          issuer_id: credential.issuer,
          category,
          expires_at: credential.expires_at,
        });
        registered = true;
      } catch (err) {
        console.warn(
          '[wallet] API-014 registration failed; credential kept on the device',
          err,
        );
      }
    }
    return { credential, registered };
  }

  return {
    /** FR-008 AC4 / FR-015: stored attributes are shown only after in-app authentication. */
    async viewProfile(
      category?: AttributeCategory,
    ): Promise<StoredAttribute[]> {
      const auth = await deps.authenticate(
        'Confirm it is you to view your details',
      );
      if (!auth.ok) throw new AuthenticationRequiredError(auth.message);
      return (await deps.storage()).getProfileAttributes(category);
    },

    /** Field names that hold a value, per category — no values, no authentication needed. */
    async storedFields(): Promise<Record<string, string[]>> {
      const rows = await (await deps.storage()).getProfileAttributes();
      const out: Record<string, string[]> = {};
      for (const r of rows) (out[r.category] ??= []).push(r.field_name);
      return out;
    },

    /**
     * FR-008 upload and FR-009 edit share this path. Validates every value
     * (AC3), invalidates through the FR-013 store action each Valid credential
     * of the category when a field it depends on changes (AC2), then saves the
     * new values encrypted on the device (AC1). If an invalidation fails
     * nothing is saved, so a Valid credential never outlives the value behind it.
     */
    async updateProfile(
      category: AttributeCategory,
      values: Record<string, string>,
    ): Promise<ProfileUpdateResult> {
      const errors = validateAttributes(category, values);
      if (Object.keys(errors).length) throw new ProfileValidationError(errors);

      const current = await storedValues(category);
      const changed: Record<string, string> = {};
      for (const [field, raw] of Object.entries(values)) {
        const v = normalizeAttribute(category, field, raw);
        if (current[field] !== v) changed[field] = v;
      }
      const fields = Object.keys(changed);
      if (fields.length === 0) return { saved: [], invalidated: [] };

      // A first upload changes nothing a credential was issued from; an edit
      // of a stored value that underlies a credential does (FR-009 AC2).
      const touchesCredential = fields.some(
        f => current[f] !== undefined && PROFILE_SCHEMA[category].find(d => d.field === f)?.underliesCredential,
      );

      const invalidated: string[] = [];
      if (touchesCredential) {
        for (const c of validCredentialsOf(category)) {
          await deps.credentials().invalidateCredential(c.id); // FR-013 (P2) → API-016
          invalidated.push(c.id);
        }
      }

      await (await deps.storage()).saveProfileAttributes(category, changed);
      return { saved: fields, invalidated };
    },

    /** First issuance from attributes the user just entered (SCR-005, FR-006/FR-007). */
    acceptIssued(
      category: AttributeCategory,
      credential: SDJWTCredential,
    ): Promise<IssuedResult> {
      const pem = deps.devicePublicKey();
      if (!pem)
        throw new ReissueError(
          'This device has no key yet. Sign in again.',
          'NO_DEVICE_KEY',
        );
      return acceptIssued(category, credential, pem);
    },

    /**
     * FR-014: request a new credential for an invalidated one, from the issuer
     * of that category only (BR-013), with the stored attributes, bound to the
     * same device key. On rejection the error is thrown to the caller and the
     * old credential stays invalidated — nothing is restored.
     */
    async reissue(
      oldCredentialId: string,
      prompts: IssuancePrompts = {},
    ): Promise<IssuedResult> {
      const { credentials, revoked } = deps.credentials();
      const old = credentials.find(c => c.id === oldCredentialId);
      if (!old)
        throw new ReissueError(
          'That credential is no longer on this phone.',
          'NOT_FOUND',
        );
      if (!revoked.has(old.id))
        throw new ReissueError(
          'Only an invalidated credential can be re-issued.',
          'NOT_INVALIDATED',
        );
      if (!isAttributeCategory(old.type)) {
        throw new ReissueError(
          'Reconnect LinkedIn from Add credential to get a new employment credential.',
          'UNSUPPORTED',
        );
      }
      const category = old.type;
      if (old.issuer !== ISSUER_DID[category]) {
        throw new ReissueError(
          'The original issuer is not the registered issuer of this category.',
          'WRONG_ISSUER',
        );
      }
      const pem = deps.devicePublicKey();
      if (!pem)
        throw new ReissueError(
          'This device has no key yet. Sign in again.',
          'NO_DEVICE_KEY',
        );

      const attributes = await storedValues(category);
      const missing = PROFILE_SCHEMA[category]
        .filter(f => f.sentToIssuer && !attributes[f.field])
        .map(f => f.label);
      if (missing.length)
        throw new ReissueError(
          `Add your ${missing.join(', ').toLowerCase()} in Profile first.`,
          'MISSING_ATTRIBUTES',
        );

      const toIssuer = Object.fromEntries(
        PROFILE_SCHEMA[category]
          .filter(f => f.sentToIssuer)
          .map(f => [f.field, attributes[f.field]]),
      );
      const credential = await deps.issuer.issue(
        category,
        toIssuer,
        pem,
        prompts,
      );
      return acceptIssued(category, credential, pem);
    },
  };
}

export type WalletManager = ReturnType<typeof createWalletManager>;
