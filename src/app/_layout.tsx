import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { useIsRestoring } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfigMissing } from '@/components/ConfigMissing';
import { LockScreen } from '@/components/LockScreen';
import { CrashState, ErrorState, OfflineFirstRun } from '@/components/LoadState';
import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useProfile } from '@/features/data/queries';
import { OfflineBanner } from '@/features/offline/OfflineBanner';
import { OfflineProvider } from '@/features/offline/OfflineProvider';
import { PrivacyProvider } from '@/features/privacy';
import { LockProvider, useLock } from '@/features/security/LockProvider';
import { initAnalytics } from '@/lib/analyticsClient';
import { initCrashReporting, reportError } from '@/lib/crashReporting';
import { PlanProvider } from '@/lib/plan';
import { isSupabaseConfigured } from '@/lib/env';
import { CACHE_MAX_AGE, queryClient } from '@/lib/queryClient';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
initCrashReporting();
initAnalytics();

/** Si una pantalla falla al dibujarse: se reporta (sin datos personales) y se ofrece reintentar. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    reportError(error);
  }, [error]);
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return <CrashState onRetry={() => void retry()} />;
}

/** Los datos se guardan en el celular: sin internet se ven los últimos. */
const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'stabl.cache.v1',
  throttleTime: 1000,
});

function RootNavigator() {
  const { session, loading } = useAuth();
  const profile = useProfile();
  const restoring = useIsRestoring();

  // Con sesión hace falta el perfil (si no, mostraríamos el onboarding por error)
  const ready = !loading && !restoring && (!session || !!profile.data || profile.isError);
  const waitingNetwork = !!session && !profile.data && profile.fetchStatus === 'paused';
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) {
    // Primera vez sin internet: aún no hay datos guardados que mostrar
    if (!loading && !restoring && waitingNetwork) return <OfflineFirstRun />;
    return <Loading />;
  }

  // Sin perfil no sabemos si ya hizo el onboarding: mejor avisar que mostrárselo otra vez
  if (session && profile.isError && !profile.data) {
    return <ErrorState onRetry={() => profile.refetch()} />;
  }

  const signedIn = !!session;
  const onboarded = profile.data?.onboarding_completed ?? false;

  return (
    <LockProvider enabled={signedIn && onboarded}>
      <Navigator signedIn={signedIn} onboarded={onboarded} />
    </LockProvider>
  );
}

function Navigator({ signedIn, onboarded }: { signedIn: boolean; onboarded: boolean }) {
  const { colors, isDark } = useTheme();
  const { locked } = useLock();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {signedIn ? <OfflineBanner /> : null}
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            headerBackTitle: 'Atrás',
          }}
        >
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && !onboarded}>
            <Stack.Screen name="onboarding" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && onboarded}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
        </Stack>
      </View>
      {locked ? <LockScreen /> : null}
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PlanProvider>
          <ThemeProvider>
            {isSupabaseConfigured ? (
              <PersistQueryClientProvider
                client={queryClient}
                persistOptions={{
                  persister,
                  maxAge: CACHE_MAX_AGE,
                  buster: 'v1',
                  dehydrateOptions: {
                    shouldDehydrateQuery: (q) =>
                      q.state.status === 'success' && q.queryKey[0] !== 'auth',
                  },
                }}
              >
                <OfflineProvider>
                  <AuthProvider>
                    <PrivacyProvider>
                      <RootNavigator />
                    </PrivacyProvider>
                  </AuthProvider>
                </OfflineProvider>
              </PersistQueryClientProvider>
            ) : (
              <ConfigMissing />
            )}
          </ThemeProvider>
        </PlanProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
