/**
 * Variables públicas de Expo. Las llaves NUNCA van en el código: vienen de .env.
 * La anon/publishable key de Supabase es pública por diseño (RLS protege los datos).
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
  /** DSN de Sentry: es público por diseño (solo permite mandar reportes). */
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
} as const;

export const isSupabaseConfigured = env.supabaseUrl !== '' && env.supabaseAnonKey !== '';
export const isAnalyticsEnabled = env.posthogKey !== '';
export const isCrashReportingEnabled = env.sentryDsn !== '';
