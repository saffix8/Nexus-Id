// Authored by Hussain Abdullah
// SCR-005 attribute entry (update mode) + SCR-006 Edit Attribute.
//   FR-008  national identity upload: stored encrypted on this phone only;
//           shown only after in-app authentication.
//   FR-009  edit: an unrelated field saves at once; a field a credential was
//           issued from invalidates it through FR-013; invalid values inline.
//   FR-014  re-issuance from the issuer of that category, bound to the same
//           device key. A rejection is shown with the issuer's reason and the
//           old credential stays invalidated.
// All logic lives in lib/wallet-management.ts; this screen only drives it.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  CircleX,
  Fingerprint,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react-native';
import type { SDJWTCredential } from '@nexusid/types';
import { AnimatedCheck } from '../components/AnimatedCheck';
import { categoryMeta } from '../lib/category';
import {
  PROFILE_SCHEMA,
  ProfileValidationError,
} from '../lib/wallet-management';
import { errorMessage } from '../lib/wallet';
import type { RootStackParamList } from '../navigation/types';
import { IssuanceCancelledError } from '../services/issuer.service';
import { walletManager } from '../services/wallet-manager';
import {
  alpha,
  colors,
  icon,
  motion,
  radius,
  space,
} from '../styles/tokens';
import {
  Button,
  IconTile,
  Screen,
  Spinner,
  Text,
  TextField,
  toast,
} from '../ui';

type Props = NativeStackScreenProps<RootStackParamList, 'ProfileDetails'>;

type Step =
  | { id: 'locked'; message?: string }
  | { id: 'form' }
  | { id: 'saving' }
  | { id: 'invalidated'; credentialId: string }
  | { id: 'reissuing'; credentialId: string; message: string }
  | { id: 'otp'; credentialId: string }
  | { id: 'secret'; credentialId: string }
  | { id: 'reissued'; credential: SDJWTCredential }
  | { id: 'rejected'; credentialId: string; message: string };

const SHORT_ISSUER = {
  identity: 'NADRA',
  education: 'HEC',
  enrollment: 'Air University',
} as const;

export function ProfileDetailsScreen({ route, navigation }: Props) {
  const { category, reissueId } = route.params;
  const meta = categoryMeta(category);
  const schema = PROFILE_SCHEMA[category];
  const issuer = SHORT_ISSUER[category];

  const [step, setStep] = useState<Step>(
    reissueId
      ? { id: 'invalidated', credentialId: reissueId }
      : { id: 'locked' },
  );
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [promptValue, setPromptValue] = useState('');
  const promptResolve = useRef<((v: string | null) => void) | null>(null);

  // FR-008 AC4: values appear only after in-app authentication.
  const unlock = useCallback(async () => {
    try {
      const rows = await walletManager.viewProfile(category);
      setValues(Object.fromEntries(rows.map(r => [r.field_name, r.value])));
      setStep({ id: 'form' });
    } catch (err) {
      setStep({
        id: 'locked',
        message: errorMessage(err, 'Authentication failed.'),
      });
    }
  }, [category]);

  useEffect(() => {
    if (!reissueId) void unlock();
  }, [reissueId, unlock]);

  // Bridge for the issuer's mid-issuance questions (NADRA code, portal password).
  const ask = (next: Step) =>
    new Promise<string | null>(resolve => {
      setPromptValue('');
      promptResolve.current = resolve;
      setStep(next);
    });
  const answer = (v: string | null) => {
    const r = promptResolve.current;
    promptResolve.current = null;
    r?.(v);
  };

  async function save() {
    setStep({ id: 'saving' });
    try {
      const { saved, invalidated } = await walletManager.updateProfile(
        category,
        values,
      );
      setErrors({});
      if (invalidated.length > 0) {
        setStep({ id: 'invalidated', credentialId: invalidated[0] });
      } else {
        toast(saved.length ? 'Details saved on this phone' : 'Nothing changed');
        navigation.goBack();
      }
    } catch (err) {
      if (err instanceof ProfileValidationError) setErrors(err.errors);
      else toast(errorMessage(err, 'Could not save your details.'));
      setStep({ id: 'form' });
    }
  }

  async function reissue(credentialId: string) {
    setStep({
      id: 'reissuing',
      credentialId,
      message: `Requesting a new credential from ${issuer}…`,
    });
    try {
      const { credential } = await walletManager.reissue(credentialId, {
        otp: () => ask({ id: 'otp', credentialId }),
        secret: () => ask({ id: 'secret', credentialId }),
      });
      setStep({ id: 'reissued', credential });
    } catch (err) {
      if (err instanceof IssuanceCancelledError) {
        setStep({ id: 'invalidated', credentialId });
        return;
      }
      setStep({
        id: 'rejected',
        credentialId,
        message: errorMessage(err, `${issuer} did not issue a new credential.`),
      });
    }
  }

  const title =
    step.id === 'reissued'
      ? 'Credential re-issued'
      : step.id === 'otp'
        ? 'Enter code'
        : meta.label;

  return (
    <Screen
      title={title}
      eyebrow={category === 'identity' ? 'National identity' : 'Your details'}
      onBack={
        step.id === 'reissuing' || step.id === 'saving'
          ? undefined
          : () => navigation.goBack()
      }
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
        >
          {step.id === 'locked' && (
            <View style={s.center}>
              <IconTile Icon={Fingerprint} color={colors.accent} />
              <Text variant="sectionTitle" align="center">
                Unlock to view your details
              </Text>
              <Text
                variant="bodySmall"
                align="center"
                style={{ maxWidth: 300 }}
              >
                {step.message ??
                  'They are stored encrypted on this phone and never sent to NexusID.'}
              </Text>
              <Button
                label="Unlock"
                Icon={Fingerprint}
                onPress={() => void unlock()}
                style={{ alignSelf: 'stretch', marginTop: space[4] }}
              />
            </View>
          )}

          {(step.id === 'form' || step.id === 'saving') && (
            <Animated.View
              entering={FadeIn.duration(motion.enter)}
              style={{ gap: space[5] }}
            >
              <View
                style={[
                  s.note,
                  {
                    borderColor: alpha(meta.color, 0.25),
                    backgroundColor: alpha(meta.color, 0.08),
                  },
                ]}
              >
                <meta.Icon
                  size={icon.header}
                  color={meta.color}
                  strokeWidth={icon.stroke}
                />
                <Text variant="bodySmall" style={{ flex: 1 }}>
                  Stored encrypted on this phone only. Sent only to{' '}
                  {meta.issuerName} when you request a credential. Changing a
                  detail your credential was issued from invalidates that
                  credential.
                </Text>
              </View>
              {schema.map(f => (
                <TextField
                  key={f.field}
                  label={f.label}
                  value={values[f.field] ?? ''}
                  onChangeText={v =>
                    setValues(prev => ({ ...prev, [f.field]: v }))
                  }
                  placeholder={f.placeholder}
                  mono={
                    f.field !== 'full_name' &&
                    f.field !== 'university' &&
                    f.field !== 'student_name'
                  }
                  autoCapitalize={
                    f.field === 'username'
                      ? 'none'
                      : f.field === 'full_name' || f.field === 'student_name'
                        ? 'words'
                        : 'none'
                  }
                  keyboardType={f.field === 'phone' ? 'phone-pad' : 'default'}
                  error={errors[f.field]}
                  hint={
                    f.underliesCredential
                      ? `Your ${meta.label.toLowerCase()} credential depends on this.`
                      : undefined
                  }
                />
              ))}
              <Button
                label="Save"
                loading={step.id === 'saving'}
                onPress={() => {
                  const present = Object.fromEntries(
                    Object.entries(values).filter(([, v]) => v !== ''),
                  );
                  setValues(present);
                  void save();
                }}
              />
            </Animated.View>
          )}

          {step.id === 'invalidated' && (
            <Animated.View
              entering={FadeIn.duration(motion.enter)}
              style={s.center}
            >
              <IconTile Icon={ShieldAlert} color={colors.warning} />
              <Text variant="sectionTitle" align="center">
                Your {meta.label.toLowerCase()} credential was invalidated
              </Text>
              <Text
                variant="bodySmall"
                align="center"
                style={{ maxWidth: 300 }}
              >
                It no longer matches your details, so it is shown as Revoked and
                cannot be used. Ask {issuer} for a new one.
              </Text>
              <View style={s.actions}>
                <Button
                  label={`Request from ${issuer}`}
                  Icon={RefreshCw}
                  onPress={() => void reissue(step.credentialId)}
                />
                <Button
                  label="Later"
                  variant="ghost"
                  onPress={() => navigation.goBack()}
                />
              </View>
            </Animated.View>
          )}

          {step.id === 'reissuing' && (
            <View style={s.center} accessibilityLiveRegion="polite">
              <Spinner color={meta.color} />
              <Text variant="sectionTitle" align="center">
                {step.message}
              </Text>
            </View>
          )}

          {(step.id === 'otp' || step.id === 'secret') && (
            <Animated.View
              entering={FadeIn.duration(motion.enter)}
              style={{ gap: space[5] }}
            >
              <Text variant="body">
                {step.id === 'otp'
                  ? `Enter the 6-digit code ${issuer} sent to your mobile number.`
                  : 'Enter your Air University portal password. It is used for this request only and not stored.'}
              </Text>
              <TextField
                label={step.id === 'otp' ? 'One-time code' : 'Portal password'}
                value={promptValue}
                onChangeText={v =>
                  setPromptValue(
                    step.id === 'otp' ? v.replace(/\D/g, '').slice(0, 6) : v,
                  )
                }
                keyboardType={step.id === 'otp' ? 'number-pad' : 'default'}
                secureTextEntry={step.id === 'secret'}
                mono={step.id === 'otp'}
                autoFocus
              />
              <Button
                label="Continue"
                disabled={
                  step.id === 'otp'
                    ? promptValue.length !== 6
                    : promptValue.length === 0
                }
                onPress={() => {
                  setStep({
                    id: 'reissuing',
                    credentialId: step.credentialId,
                    message: `Waiting for ${issuer}…`,
                  });
                  answer(promptValue);
                }}
              />
              <Button
                label="Cancel"
                variant="ghost"
                onPress={() => answer(null)}
              />
            </Animated.View>
          )}

          {step.id === 'rejected' && (
            <Animated.View
              entering={FadeIn.duration(motion.enter)}
              style={s.center}
            >
              <IconTile Icon={CircleX} color={colors.danger} />
              <Text variant="sectionTitle" align="center">
                {issuer} did not issue a new credential
              </Text>
              <Text
                variant="bodySmall"
                align="center"
                style={{ maxWidth: 300 }}
              >
                {step.message}
              </Text>
              <Text
                variant="bodySmall"
                align="center"
                style={{ maxWidth: 300, color: colors.textFaint }}
              >
                Your old credential stays invalidated.
              </Text>
              <View style={s.actions}>
                <Button
                  label="Try again"
                  onPress={() => void reissue(step.credentialId)}
                />
                <Button
                  label="Cancel"
                  variant="ghost"
                  onPress={() =>
                    navigation.navigate('Tabs', { screen: 'Wallet' })
                  }
                />
              </View>
            </Animated.View>
          )}

          {step.id === 'reissued' && (
            <View style={[s.center, { gap: space[5] }]}>
              <AnimatedCheck size={88} />
              <Text variant="pageTitle" align="center">
                New credential issued
              </Text>
              <Text variant="bodySmall" align="center">
                {meta.issuerName} issued a new {meta.label} credential to this
                phone's device key. The old one stays revoked.
              </Text>
              <Button
                label="Go to wallet"
                onPress={() => {
                  toast('Credential re-issued');
                  navigation.navigate('Tabs', { screen: 'Wallet' });
                }}
                style={{ alignSelf: 'stretch' }}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: space.page },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    paddingVertical: space[8],
  },
  actions: { alignSelf: 'stretch', gap: space[3], marginTop: space[4] },
  note: {
    flexDirection: 'row',
    gap: space[3],
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space[4],
  },
});

