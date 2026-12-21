// apps/mobile/src/services/notification.service.ts
//
// Firebase Cloud Messaging on the wallet (CON-011, SI-006, EXT-005), modular
// API of @react-native-firebase/messaging v27. Handles two pushes:
//
//   VERIFICATION_REQUEST — FR-019: open SCR-008 for the request.
//   CREDENTIAL_REVOKED   — FR-018 / NFR-020: record the revocation on the
//                          device and tell the End User which credential.
//
// Nothing here depends on the push arriving: the wallet also reads API-015
// whenever it opens (FR-018 AC4), and the request list is read from API-034.
//
// Firebase is optional at build time. Without android/app/google-services.json
// there is no default Firebase app, every call below is skipped, and the
// wallet keeps working on its polling paths.

import { PermissionsAndroid, Platform } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import {
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from '@react-native-firebase/messaging';
import { navigationRef } from '../navigation/navigationRef';
import { storageService } from './storage.service';

// ─── Payloads (all FCM data values are strings) ──────────────────────────────

type PushPayload =
  | { type: 'VERIFICATION_REQUEST'; requestId: string }
  | {
      type: 'CREDENTIAL_REVOKED';
      credentialId: string;
      credentialName: string;
      revokedAt: string;
    };

function str(data: RemoteMessage['data'], key: string): string | null {
  const v = data?.[key];
  return typeof v === 'string' && v ? v : null;
}

/** Validates the data payload; anything unexpected is ignored. */
export function parsePush(message: RemoteMessage): PushPayload | null {
  const data = message.data;
  switch (str(data, 'type')) {
    case 'VERIFICATION_REQUEST': {
      const requestId = str(data, 'verification_request_id');
      return requestId ? { type: 'VERIFICATION_REQUEST', requestId } : null;
    }
    case 'CREDENTIAL_REVOKED': {
      const credentialId = str(data, 'credential_id');
      if (!credentialId) return null;
      return {
        type: 'CREDENTIAL_REVOKED',
        credentialId,
        credentialName: str(data, 'credential_name') ?? 'A credential',
        revokedAt: str(data, 'revoked_at') ?? new Date().toISOString(),
      };
    }
    default:
      return null;
  }
}

/** True when google-services.json was built in and Firebase is usable. */
export function isPushAvailable(): boolean {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

// ─── Background (registered in index.js, outside React) ──────────────────────

/**
 * Runs while the app is in the background or killed. Only stores the
 * revocation; the system tray shows the notification itself. The store has
 * no key requirement for this, so it works headless.
 */
export function registerBackgroundHandler(): void {
  if (!isPushAvailable()) return;
  setBackgroundMessageHandler(getMessaging(), async message => {
    const push = parsePush(message);
    if (push?.type === 'CREDENTIAL_REVOKED') {
      await storageService.addRevocations({
        [push.credentialId]: push.revokedAt,
      });
    }
  });
}

// ─── Foreground (started after sign-in) ──────────────────────────────────────

export interface PushHandlers {
  /** Sends the FCM token to the backend for this End User (users.push_token). */
  saveToken: (token: string) => Promise<void>;
  /** Records revocations in the wallet store, so the UI updates at once. */
  applyRevocations: (entries: Record<string, string>) => Promise<void>;
  /** Shows a short message (toast). */
  notify: (message: string) => void;
}

function openFromTap(push: PushPayload | null): void {
  if (!push || !navigationRef.isReady()) return;
  if (push.type === 'VERIFICATION_REQUEST') {
    navigationRef.navigate('Request', { requestId: push.requestId });
  } else {
    navigationRef.navigate('Tabs', { screen: 'Wallet' });
  }
}

async function requestAndroidPermission(): Promise<void> {
  // Android 13+ needs a runtime grant to show notifications. A refusal is not
  // an error: the wallet still catches up through API-015 and API-034.
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
  }
}

/**
 * Starts push handling for the signed-in End User. Returns a function that
 * stops it (on sign-out). A no-op when Firebase is not configured.
 */
export async function startPush(handlers: PushHandlers): Promise<() => void> {
  if (!isPushAvailable()) {
    console.info(
      '[push] Firebase not configured (no google-services.json) — push disabled.',
    );
    return () => {};
  }
  const messaging = getMessaging();
  await requestAndroidPermission();

  const handle = async (
    push: PushPayload | null,
    tapped: boolean,
  ): Promise<void> => {
    if (!push) return;
    if (push.type === 'CREDENTIAL_REVOKED') {
      await handlers.applyRevocations({ [push.credentialId]: push.revokedAt });
      if (!tapped)
        handlers.notify(`${push.credentialName} was revoked by its issuer.`);
    }
    if (tapped || push.type === 'VERIFICATION_REQUEST') openFromTap(push);
  };

  const stopMessage = onMessage(messaging, message =>
    handle(parsePush(message), false),
  );
  const stopOpened = onNotificationOpenedApp(messaging, message =>
    handle(parsePush(message), true),
  );
  const stopToken = onTokenRefresh(messaging, token => {
    handlers.saveToken(token).catch(() => {});
  });

  try {
    await handlers.saveToken(await getToken(messaging));
  } catch (err) {
    console.warn(
      '[push] could not register the FCM token:',
      err instanceof Error ? err.message : err,
    );
  }

  // The app was opened from a notification while it was not running.
  await handle(
    parsePush((await getInitialNotification(messaging)) ?? {}),
    true,
  );

  return () => {
    stopMessage();
    stopOpened();
    stopToken();
  };
}
