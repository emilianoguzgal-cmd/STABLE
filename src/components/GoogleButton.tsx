import { useState } from 'react';
import { View } from 'react-native';

import { authErrorMessage } from '@/features/auth/AuthProvider';
import { signInWithGoogle, useGoogleEnabled } from '@/features/auth/google';
import { spacing, useTheme } from '@/theme';

import { Banner, Button, Row, T } from './ui';

/** "Continuar con Google". No aparece hasta que Google esté activado en Supabase. */
export function GoogleButton() {
  const enabled = useGoogleEnabled();
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!enabled) return null;

  const onPress = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(authErrorMessage(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <Row gap={spacing.md}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <T variant="caption">o</T>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </Row>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Button
        title="Continuar con Google"
        icon="logo-google"
        variant="secondary"
        onPress={onPress}
        loading={busy}
      />
    </View>
  );
}
