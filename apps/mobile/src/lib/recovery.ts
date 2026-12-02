// Authored by Hussain Abdullah
// FR-037 account recovery on the NEW phone (UC-007 steps 8–10, API-029).
//
// The recovery page on the web portal shows a single-use QR code after the
// password and the issuer re-verification succeeded. This module, given that
// scanned code:
//   1. makes a NEW key pair in the Android Keystore (the private key never
//      leaves it, CON-009) and signs the code with it (ALG-007);
//   2. registers the public half with the code (API-029) — the backend links
//      this phone to the account and hands back the issuers' confirmations;
//   3. asks each issuer to re-issue its credential bound to the new key,
//      checks the result and stores it encrypted + registers it (API-014).
//
// Platform-free: every effect is injected, so the same code runs in the app
// (screens/RecoverScreen.tsx) and in the backend's IT-013 test.

import type { SDJWTCredential } from '@nexusid/types';

export interface RecoveryConfirmation {
  issuer_id: string;
  category: string;
  confirmation_id: string;
  confirmation: string;
  expires_at: string;
}

/** API-029 201 body. */
export interface RecoveryRegistration {
  device_id: string;
  user_id: string;
  token: string;
  expires_at: string;
  confirmations: RecoveryConfirmation[];
  categories: string[];
}

export interface RecoveryDeps {
  /** Removes any key on this phone and creates a new one; returns the public PEM. */
  newDeviceKey(): Promise<string>;
  /** Signs with the new key (biometric prompt in the app). */
  sign(data: string): Promise<string>;
  pushToken(): Promise<string>;
  deviceInfo(): Record<string, unknown>;
  /** API-029. */
  registerDevice(body: {
    challenge: string;
    public_key: string;
    signature: string;
    push_token: string;
    device_info: Record<string, unknown>;
  }): Promise<RecoveryRegistration>;
  /** The phone is linked: keep the session so API-014 calls are authorised. */
  signedIn(
    reg: RecoveryRegistration,
    publicKeyPem: string,
  ): Promise<void> | void;
  /** IF-001 /reissue at the issuer of `category` (never via the backend). */
  reissue(
    category: string,
    confirmation: string,
    publicKeyPem: string,
  ): Promise<SDJWTCredential>;
  /** Checks issuer + key binding, stores encrypted, registers (API-014). */
  accept(
    category: string,
    credential: SDJWTCredential,
    publicKeyPem: string,
  ): Promise<void>;
}

export interface RecoveryOutcome {
  userId: string;
  reissued: string[];
  failed: Array<{ category: string; message: string }>;
}

/** Must match qrChallengeSigningInput in the backend's qr-challenge.service.ts. */
export function recoverySigningInput(
  challengeId: string,
  code: string,
): string {
  return `nexusid-qr:RECOVERY:${challengeId}:${code}`;
}

export async function recoverOnThisDevice(
  scanned: { challengeId: string; code: string },
  deps: RecoveryDeps,
): Promise<RecoveryOutcome> {
  const publicKeyPem = await deps.newDeviceKey();
  const signature = await deps.sign(
    recoverySigningInput(scanned.challengeId, scanned.code),
  );

  const reg = await deps.registerDevice({
    challenge: scanned.code,
    public_key: publicKeyPem,
    signature,
    push_token: await deps.pushToken(),
    device_info: deps.deviceInfo(),
  });
  await deps.signedIn(reg, publicKeyPem);

  // One credential per recovered category, from the issuer that confirmed it.
  const reissued: string[] = [];
  const failed: RecoveryOutcome['failed'] = [];
  for (const category of reg.categories) {
    const conf = reg.confirmations.find(c => c.category === category);
    if (!conf) {
      failed.push({
        category,
        message: 'No issuer confirmation for this category.',
      });
      continue;
    }
    try {
      const credential = await deps.reissue(
        category,
        conf.confirmation,
        publicKeyPem,
      );
      await deps.accept(category, credential, publicKeyPem);
      reissued.push(category);
    } catch (err) {
      failed.push({
        category,
        message: err instanceof Error ? err.message : 'Re-issuance failed.',
      });
    }
  }

  return { userId: reg.user_id, reissued, failed };
}
