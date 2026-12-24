import * as Sentry from '@sentry/react-native';

import { env, isCrashReportingEnabled } from './env';
import { scrubBreadcrumb, scrubEvent } from './errorScrub';

let started = false;

/**
 * Reportes de fallas (Sentry, plan gratis). Solo se activa si hay DSN en el entorno;
 * sin DSN no se manda nada y la app funciona igual. En Expo Go funciona en modo JS
 * (errores de JavaScript); las fallas nativas solo se ven en una build.
 * Nunca manda montos, nombres ni correos: ver errorScrub.ts.
 */
export function initCrashReporting(): void {
  if (started || !isCrashReportingEnabled) return;
  try {
    Sentry.init({
      dsn: env.sentryDsn,
      sendDefaultPii: false,
      environment: __DEV__ ? 'development' : 'preview',
      tracesSampleRate: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      maxBreadcrumbs: 30,
      beforeSend: (event) => scrubEvent(event),
      beforeBreadcrumb: (b) => scrubBreadcrumb(b),
    });
    started = true;
  } catch {
    // Los reportes nunca rompen la app
  }
}

/** Para un ErrorBoundary: reporta un error ya atrapado. */
export function reportError(error: unknown): void {
  if (!started) return;
  try {
    Sentry.captureException(error);
  } catch {
    // nada
  }
}
