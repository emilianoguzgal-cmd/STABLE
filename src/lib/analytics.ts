/**
 * Analítica (PostHog). Regla: NUNCA mandar montos ni datos personales.
 * Si no hay llave en .env, no se envía nada y la app funciona igual.
 */
export type AnalyticsEvent =
  | 'onboarding_completed'
  | 'expense_added'
  | 'payment_marked_paid'
  | 'goal_contribution'
  | 'period_closed'
  | 'weekly_review_opened'
  | 'card_statement_paid'
  | 'loan_created'
  | 'guide_completed'
  | 'pro_guide_completed'
  | 'group_created'
  | 'offline_sync'
  | 'search_used'
  | 'budget_alert';

/** Solo propiedades no sensibles (tipos, conteos, banderas). */
export type AnalyticsProps = Record<string, string | number | boolean>;

type Sink = (event: AnalyticsEvent, props?: AnalyticsProps) => void;

let sink: Sink | null = null;

export function setAnalyticsSink(next: Sink | null) {
  sink = next;
}

const FORBIDDEN = /amount|monto|cents|saldo|balance|email|correo|name|nombre|note|nota/i;

/** Elimina cualquier propiedad que pueda ser monto o dato personal. */
export function sanitizeProps(props: AnalyticsProps = {}): AnalyticsProps {
  const out: AnalyticsProps = {};
  for (const [k, v] of Object.entries(props)) {
    if (!FORBIDDEN.test(k)) out[k] = v;
  }
  return out;
}

export function track(event: AnalyticsEvent, props?: AnalyticsProps) {
  try {
    sink?.(event, sanitizeProps(props));
  } catch {
    // La analítica nunca rompe la app
  }
}
