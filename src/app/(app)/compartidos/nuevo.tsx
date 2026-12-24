import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { useProfile } from '@/features/data/queries';
import { useOfflineStatus } from '@/features/offline/OfflineProvider';
import { createGroup, sharedKeys } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { track } from '@/lib/analytics';
import { spacing } from '@/theme';

/** Crear grupo (necesita internet). */
export default function NuevoGrupo() {
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useProfile();
  const shared = useShared();
  const offline = useOfflineStatus();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (name.trim() === '') return setError('Ponle nombre.');
    if (!shared.canAdd) return setError('Con el plan gratis tienes 1 grupo activo.');
    setBusy(true);
    setError(null);
    try {
      const g = await createGroup(name, profile.data?.display_name ?? '');
      track('group_created', { groups: shared.activeCount + 1 });
      await qc.invalidateQueries({ queryKey: sharedKeys.all });
      router.replace({ pathname: '/compartidos/[id]', params: { id: g.id } });
    } catch {
      setError('No pudimos crearlo. Revisa tu conexión.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      {!offline.online ? (
        <Banner
          tone="neutral"
          icon="cloud-offline-outline"
          title="Necesitas internet para crearlo"
        />
      ) : null}
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Nombre"
        placeholder="Casa, viaje, pareja…"
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoFocus
      />
      <T variant="caption">Después invitas a los demás con un código. Necesitan cuenta en STABL.</T>
      <Button title="Crear" onPress={save} loading={busy} disabled={!offline.online} />
    </Screen>
  );
}
