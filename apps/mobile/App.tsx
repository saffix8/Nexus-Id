/**
 * NexusID Android wallet — app root.
 * Dark only (DESIGN.md). Providers: gesture handler (bottom sheet), safe area, navigation.
 *
 * @format
 */
import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { RootNavigator } from './src/navigation/RootNavigator';
import { navigationRef } from './src/navigation/navigationRef';
import { colors } from './src/styles/tokens';
import { toast, ToastHost } from './src/ui';
import { startPush } from './src/services/notification.service';
import { useAuthStore } from './src/store/auth.store';
import { useCredentialsStore } from './src/store/credentials.store';

const theme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.bg,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
};

/** FCM for the signed-in End User: token to the backend, revocations into the wallet. */
function usePush(): void {
  const userId = useAuthStore(s => (s.isAuthenticated ? s.userId : null));
  useEffect(() => {
    if (!userId) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void startPush({
      saveToken: async token => {
        const { apiService } = await import('./src/services/api.service');
        await apiService.updatePushToken(userId, token);
      },
      applyRevocations: entries => useCredentialsStore.getState().applyRevocations(entries),
      notify: message => toast(message),
    }).then(fn => {
      if (cancelled) fn();
      else stop = fn;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [userId]);
}

export default function App() {
  usePush();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <NavigationContainer ref={navigationRef} theme={theme}>
          <RootNavigator />
        </NavigationContainer>
        <ToastHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
