import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfigMissing } from '@/components/ConfigMissing';
import { LockScreen } from '@/components/LockScreen';
import { ErrorState } from '@/components/LoadState';
import { Loading } from '@/components/ui';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useProfile } from '@/features/data/queries';
import { PrivacyProvider } from '@/features/privacy';
import { LockProvider, useLock } from '@/features/security/LockProvider';
import { initAnalytics } from '@/lib/analyticsClient';
import { PlanProvider } from '@/lib/plan';
import { isSupabaseConfigured } from '@/lib/env';
import { ThemeProvider, useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
initAnalytics();

function RootNavigator() {
  const { session, loading } = useAuth();
  const profile = useProfile();

  const ready = !loading && (!session || !profile.isLoading);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return <Loading />;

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
      {locked ? <LockScreen /> : null}
    </>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PlanProvider>
          <ThemeProvider>
            {isSupabaseConfigured ? (
              <QueryClientProvider client={queryClient}>
                <AuthProvider>
                  <PrivacyProvider>
                    <RootNavigator />
                  </PrivacyProvider>
                </AuthProvider>
              </QueryClientProvider>
            ) : (
              <ConfigMissing />
            )}
          </ThemeProvider>
        </PlanProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
