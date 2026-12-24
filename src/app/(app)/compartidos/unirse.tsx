import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { ProLocked } from '@/components/ProLocked';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { useProfile } from '@/features/data/queries';
import { useOfflineStatus } from '@/features/offline/OfflineProvider';
import { joinGroup, sharedKeys } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { normalizeInviteCode } from '@/lib/finance';
import { spacing } from '@/theme';

/** Entrar a un grupo con código o link (necesita internet). */
export default function Unirse() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useProfile();
  const shared = useShared();
  const offline = useOfflineStatus();
  const [code, setCode] = useState(params.code ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    const clean = normalizeInviteCode(code);
    if (!clean) return setError('El código tiene 8 letras y números.');
    setBusy(true);
    setError(null);
    try {
      const id = await joinGroup(clean, profile.data?.display_name ?? '');
      await qc.invalidateQueries({ queryKey: sharedKeys.all });
      router.replace({ pathname: '/compartidos/[id]', params: { id } });
    } catch (e) {
      setError(
        e instanceof Error && /no válido/.test(e.message)
          ? 'Ese código no existe.'
          : 'No pudimos entrar. Revisa tu conexión.',
      );
      setBusy(false);
    }
  };

  if (!shared.loading && !shared.canAdd) {
    return (
      <Screen edges={[]}>
        <ProLocked
          feature="compartidasPro"
          body="Con el plan gratis tienes 1 grupo activo. Archiva uno o pásate a Pro."
        />
      </Screen>
    );
  }

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      {!offline.online ? (
        <Banner
          tone="neutral"
          icon="cloud-offline-outline"
          title="Necesitas internet para entrar"
        />
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Código"
        placeholder="ABCD-2345"
        value={code}
        onChangeText={setCode}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={10}
        autoFocus={!params.code}
      />
      <T variant="caption">Pídeselo a quien creó el grupo.</T>
      <Button title="Entrar" onPress={join} loading={busy} disabled={!offline.online} />
    </Screen>
  );
}
