// Authored by Hussain Abdullah
// FR-037 account recovery on a new phone (UC-007 steps 8–10). Reached from the
// sign-in screen. The web portal's recovery page (SCR-016) shows a single-use
// code after the password and issuer re-verification; this screen takes it,
// makes a new Keystore key, links the phone (API-029) and re-issues the
// credentials (lib/recovery.ts). Like ScanScreen on Android, the code is
// pasted ("Copy code" on the recovery page): the camera QR output is iOS-only.
import React, { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LifeBuoy } from 'lucide-react-native';
import type { SDJWTCredential } from '@nexusid/types';
import { apiService, ApiError } from '../services/api.service';
import { issuerService, isAttributeCategory } from '../services/issuer.service';
import { parsePairingPayload } from '../lib/pairing';
import { recoverOnThisDevice, type RecoveryOutcome } from '../lib/recovery';
import { errorMessage } from '../lib/wallet';
import { useAuthStore } from '../store/auth.store';
import { useSessionStore } from '../store/session.store';
import type { RootStackParamList } from '../navigation/types';
import { space } from '../styles/tokens';
import { AnimatedCheck } from '../components/AnimatedCheck';
import { Button, IconTile, Screen, Text, TextField } from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Recover'>;

type Phase =
  | { kind: 'form'; error?: string }
  | { kind: 'working'; step: string }
  | { kind: 'done'; outcome: RecoveryOutcome; session: { userId: string; token: string; pem: string } };

const KEY_ALIAS = 'recovery';
/** Replaced by the real FCM token once push starts after sign-in. */
const PENDING_PUSH_TOKEN = 'pending-fcm-registration';

const CATEGORY_LABEL: Record<string, string> = {
  identity: 'National identity',
  education: 'Education',
  enrollment: 'Enrollment',
};

export function RecoverScreen({ navigation }: Props) {
  const [link, setLink] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'form' });

  async function recover() {
    const payload = parsePairingPayload(link);
    if (!payload || payload.purpose !== 'RECOVERY') {
      setPhase({
        kind: 'form',
        error:
          'That is not a NexusID recovery code. Copy the code from the recovery page on your computer.',
      });
      return;
    }
    try {
      const { keystoreService } = await import('../services/keystore.service');
      const { walletManager } = await import('../services/wallet-manager');
      let session: { userId: string; token: string; pem: string } | null = null;
      const outcome = await recoverOnThisDevice(payload, {
        async newDeviceKey() {
          setPhase({
            kind: 'working',
            step: 'Creating a new key in this phone’s Keystore…',
          });
          await keystoreService.deleteKeyPair(KEY_ALIAS);
          return (await keystoreService.generateKeyPair(KEY_ALIAS))
            .publicKeyPEM;
        },
        sign: data =>
          keystoreService.signData(
            KEY_ALIAS,
            data,
            'Link this phone to your NexusID account',
          ),
        pushToken: async () => PENDING_PUSH_TOKEN,
        deviceInfo: () => ({ platform: 'android' }),
        async registerDevice(body) {
          setPhase({
            kind: 'working',
            step: 'Linking this phone to your account…',
          });
          return apiService.recoveryRegisterDevice(body);
        },
        // Signing in flips the navigator away from this screen, so it waits for
        // "Open wallet". Until then API-014 uses the token api.service saved,
        // and the wallet uses this public key.
        signedIn(reg, pem) {
          session = { userId: reg.user_id, token: reg.token, pem };
          useAuthStore.getState().setPublicKey(pem);
        },
        async reissue(category, confirmation, pem) {
          setPhase({
            kind: 'working',
            step: `Getting your ${(CATEGORY_LABEL[category] ?? category).toLowerCase()} credential again…`,
          });
          if (!isAttributeCategory(category as SDJWTCredential['type']))
            throw new Error('This category cannot be re-issued here.');
          return issuerService.reissueForRecovery(
            category as 'identity' | 'education' | 'enrollment',
            confirmation,
            pem,
          );
        },
        async accept(category, credential) {
          await walletManager.acceptIssued(
            category as 'identity' | 'education' | 'enrollment',
            credential,
          );
        },
      });
      if (!session) throw new Error('Recovery did not link this phone.');
      setPhase({ kind: 'done', outcome, session });
    } catch (err) {
      // 400 invalid, 401 signature, 403 revoked key, 409 used, 410 expired — the server says which.
      setPhase({
        kind: 'form',
        error:
          err instanceof ApiError
            ? err.message
            : errorMessage(
                err,
                'Recovery did not finish. Ask the recovery page for a new code.',
              ),
      });
    }
  }

  if (phase.kind === 'done') {
    const { reissued, failed } = phase.outcome;
    return (
      <Screen
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          gap: space[4],
          padding: space.page,
        }}
      >
        <AnimatedCheck size={112} />
        <Text variant="pageTitle" align="center">
          Account recovered
        </Text>
        <Text variant="bodySmall" align="center" style={{ maxWidth: 300 }}>
          This phone now holds your key. Your old phone can no longer sign in or
          share proofs.
        </Text>
        {reissued.length > 0 && (
          <Text variant="bodySmall" align="center">
            Re-issued: {reissued.map(c => CATEGORY_LABEL[c] ?? c).join(', ')}
          </Text>
        )}
        {failed.map(f => (
          <Text key={f.category} variant="bodySmall" align="center">
            {CATEGORY_LABEL[f.category] ?? f.category}: {f.message} Add it again
            from the wallet.
          </Text>
        ))}
        <Button
          label="Open wallet"
          onPress={() => {
            const { userId, token, pem } = phase.session;
            useAuthStore.getState().login(userId, token, pem);
            useSessionStore.getState().setUnlocked(true);
          }}
          style={{ alignSelf: 'stretch', marginTop: space[4] }}
        />
      </Screen>
    );
  }

  const working = phase.kind === 'working';
  return (
    <Screen
      onBack={working ? undefined : navigation.goBack}
      title="Recover account"
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: space.page,
            paddingTop: space[3],
            gap: space[5],
          }}
        >
          <View style={{ alignItems: 'center', gap: space[3] }}>
            <IconTile Icon={LifeBuoy} />
            <Text variant="bodySmall" align="center" style={{ maxWidth: 320 }}>
              Lost your phone? On a computer, open NexusID → Sign in → Recover
              account. After you re-verify, copy the code it shows and paste it
              here. It works once, for 2 minutes.
            </Text>
          </View>
          <TextField
            label="Recovery code"
            value={link}
            onChangeText={t => {
              setLink(t);
              if (phase.kind === 'form' && phase.error)
                setPhase({ kind: 'form' });
            }}
            placeholder="http://localhost:3000/pair#p=…&t=RECOVERY"
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            mono
            error={phase.kind === 'form' ? phase.error : undefined}
          />
          <Button
            label={working ? 'Recovering…' : 'Recover on this phone'}
            loading={working}
            disabled={!link.trim() || working}
            onPress={() => void recover()}
          />
          {working && (
            <Text
              variant="bodySmall"
              align="center"
              accessibilityLiveRegion="polite"
            >
              {phase.step}
            </Text>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
