import { onlineManager, useQueryClient } from '@tanstack/react-query';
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
        body="Revisa tu conexión."
      />
      <Button title="Reintentar" icon="refresh" onPress={onRetry} />
    </View>
  );
}

/** Primera vez sin internet: todavía no hay datos guardados en el celular. */
export function OfflineFirstRun() {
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
        title="Sin conexión"
        body="Conéctate una vez para traer tus datos. Después puedes usar STABL sin internet."
      />
    </View>
  );
}

/**
 * Carga de una pantalla: indicador mientras llegan los datos y, si algo falla o
 * tarda demasiado, un mensaje con "Reintentar" en vez de girar sin fin.
 */
export function LoadState({ onRetry }: { onRetry?: () => Promise<unknown> }) {
  const qc = useQueryClient();
  const online = useSyncExternalStore(
    onlineManager.subscribe.bind(onlineManager),
    () => onlineManager.isOnline(),
    () => true,
  );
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

  if (!online) return <OfflineFirstRun />;
  if (failed || slow) return <ErrorState onRetry={retry} slow={!failed} />;
  return <Loading />;
}

function hasFailed(qc: ReturnType<typeof useQueryClient>): boolean {
  return qc
    .getQueryCache()
    .findAll({ type: 'active' })
    .some((q) => q.state.status === 'error' && q.state.data === undefined);
}

/** Pantalla cuando algo falla al dibujar (ErrorBoundary). Tus datos no se pierden. */
export function CrashState({ onRetry }: { onRetry: () => void }) {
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
        icon="alert-circle"
        title="Algo salió mal"
        body="Tus datos están a salvo. Intenta otra vez."
      />
      <Button title="Reintentar" icon="refresh" onPress={onRetry} />
    </View>
  );
}
