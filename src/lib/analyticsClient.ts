import PostHog from 'posthog-react-native';

import { onSynced } from '@/features/offline/runtime';

import { setAnalyticsSink, track } from './analytics';
import { env, isAnalyticsEnabled } from './env';

let client: PostHog | null = null;

/**
 * Inicia PostHog solo si hay llave en .env. Sin llave, la app funciona igual y no manda nada.
 * No se identifica al usuario (ni correo ni nombre): los eventos son anónimos por dispositivo.
 */
export function initAnalytics(): void {
  if (client || !isAnalyticsEnabled) return;
  try {
    client = new PostHog(env.posthogKey, {
      host: env.posthogHost,
      captureAppLifecycleEvents: false,
      enableSessionReplay: false,
      // Solo los eventos definidos en analytics.ts; sin propiedades automáticas de pantalla
      persistence: 'file',
    });
    const c = client;
    setAnalyticsSink((event, props) => {
      c.capture(event, props);
    });
    // Cambios hechos sin internet que ya se subieron (solo conteos)
    onSynced((r) => {
      if (r.afterOffline) track('offline_sync', { sent: r.sent, rejected: r.rejected });
    });
  } catch {
    client = null;
    setAnalyticsSink(null);
  }
}

/** Al cerrar sesión: nuevo id anónimo para no ligar cuentas en el mismo teléfono. */
export function resetAnalytics(): void {
  try {
    client?.reset();
  } catch {
    // nada
  }
}
