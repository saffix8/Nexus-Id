// Authored by Hussain Abdullah
// Wallet display rules shared by the screens.
import type { SDJWTCredential } from '@nexusid/types';
import {
  base64urlDecodeBytes,
  disclosableFields,
  utf8Decode,
} from '../crypto/holder';

/**
 * The credential ID the registry uses: the signed `jti` the issuer, the
 * backend and every proof share (not the wallet-local `cred.id`).
 */
export function credentialJti(cred: SDJWTCredential): string | null {
  try {
    const payload: unknown = JSON.parse(
      utf8Decode(
        base64urlDecodeBytes(cred.sd_jwt.split('~')[0].split('.')[1] ?? ''),
      ),
    );
    const jti =
      payload && typeof payload === 'object'
        ? (payload as { jti?: unknown }).jti
        : undefined;
    return typeof jti === 'string' && jti ? jti : null;
  } catch {
    return null;
  }
}

export type CredentialUiStatus = 'valid' | 'expired' | 'revoked';

export function credentialStatus(
  cred: SDJWTCredential,
  revoked: ReadonlySet<string>,
  now = Date.now(),
): CredentialUiStatus {
  if (revoked.has(cred.id)) return 'revoked';
  const exp = Date.parse(cred.expires_at);
  if (!Number.isNaN(exp) && exp <= now) return 'expired';
  return 'valid';
}

/** First valid credential that carries the requested predicate as a disclosure (same rule as the web holder). */
export function pickCredentialFor(
  predicate: string,
  creds: SDJWTCredential[],
  revoked: ReadonlySet<string>,
): SDJWTCredential | null {
  const valid = creds.filter(c => credentialStatus(c, revoked) === 'valid');
  return valid.find(c => disclosableFields(c).includes(predicate)) ?? null;
}

export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
