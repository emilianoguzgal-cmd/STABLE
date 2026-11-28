import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { View } from 'react-native';

import { Logo } from './Logo';
import { Card, Screen, T } from './ui';
import { spacing } from '@/theme';

/** Se muestra si falta EXPO_PUBLIC_SUPABASE_URL o EXPO_PUBLIC_SUPABASE_ANON_KEY en .env */
export function ConfigMissing() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);
  return (
    <Screen contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={{ alignItems: 'center', gap: spacing.md }}>
        <Logo size={72} />
        <T variant="title">Falta configurar STABL</T>
      </View>
      <Card>
        <T>
          Copia <T style={{ fontWeight: '700' }}>.env.example</T> a{' '}
          <T style={{ fontWeight: '700' }}>.env</T> y llena EXPO_PUBLIC_SUPABASE_URL y
          EXPO_PUBLIC_SUPABASE_ANON_KEY. Luego reinicia con npx expo start -c.
        </T>
      </Card>
    </Screen>
  );
}
