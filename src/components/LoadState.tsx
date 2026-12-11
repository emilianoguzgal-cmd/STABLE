import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { spacing, useTheme } from '@/theme';

import { Button, EmptyState, Loading } from './ui';

const SLOW_MS = 12_000;

/** Mensaje de error de carga con botón para reintentar. */
export function ErrorState({ onRetry, slow }: { onRetry: () => void; slow?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: spacing.xl,
        backgroundColor: colors.background,
      }}
    >
      <EmptyState
        icon="cloud-offline"
        title={slow ? 'Está tardando más de lo normal' : 'No pudimos cargar tus datos'}
        body="Tu información está a salvo. Revisa tu conexión e intenta de nuevo."
      />
      <Button title="Reintentar" icon="refresh" onPress={onRetry} />
    </View>
  );
}

/**
 * Carga de una pantalla: indicador mientras llegan los datos y, si algo falla o
 * tarda demasiado, un mensaje con "Reintentar" en vez de girar sin fin.
 */
export function LoadState({ onRetry }: { onRetry?: () => Promise<unknown> }) {
  const qc = useQueryClient();
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const subscribe = useCallback((cb: () => void) => qc.getQueryCache().subscribe(cb), [qc]);
  const failed = useSyncExternalStore(
    subscribe,
    () => hasFailed(qc),
    () => false,
  );

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [attempt]);

  const retry = () => {
    setSlow(false);
    setAttempt((a) => a + 1);
    Promise.resolve(onRetry?.())
      .catch(() => undefined)
      .then(() => qc.invalidateQueries())
      .catch(() => undefined);
  };

  if (failed || slow) return <ErrorState onRetry={retry} slow={!failed} />;
  return <Loading />;
}

function hasFailed(qc: ReturnType<typeof useQueryClient>): boolean {
  return qc
    .getQueryCache()
    .findAll({ type: 'active' })
    .some((q) => q.state.status === 'error' && q.state.data === undefined);
}
