/**
 * Limpieza de reportes de errores (Sentry) antes de mandarlos.
 * Regla: nunca montos, nombres ni correos. Se quita todo lo que pueda traerlos
 * (usuario, datos extra, migas de consola, parámetros) y se tachan montos y correos
 * de los mensajes. Los nombres no se pueden detectar en texto libre, por eso se
 * quitan las fuentes que los traen (usuario, parámetros, consola).
 */

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
/** "$3,423.50", "$ 500", "-$20" */
const MONEY = /-?\$\s?\d[\d,]*(\.\d+)?/g;
/** Números de 3+ cifras, con comas o decimales (posibles montos o centavos) */
const NUMBER = /-?\b\d{1,3}(,\d{3})+(\.\d+)?\b|-?\b\d+\.\d+\b|-?\b\d{3,}\b/g;

export function scrubText(text: string): string {
  return text.replace(EMAIL, '[correo]').replace(MONEY, '[monto]').replace(NUMBER, '[número]');
}

/** Contextos que Sentry llena con datos del teléfono y de la app (sin datos personales). */
const SAFE_CONTEXTS = new Set(['os', 'device', 'app', 'runtime', 'react_native_context', 'trace']);

interface Breadcrumb {
  category?: string;
  message?: string;
  data?: object;
}

/** La forma mínima de un evento de Sentry que se limpia aquí. */
export interface ScrubbableEvent {
  message?: string;
  user?: object;
  extra?: object;
  request?: object;
  exception?: { values?: { value?: string }[] };
  breadcrumbs?: Breadcrumb[];
  contexts?: object;
}

export function scrubEvent<E extends ScrubbableEvent>(event: E): E {
  const out: E = { ...event };
  delete out.user;
  delete out.extra;
  delete out.request;
  if (typeof out.message === 'string') out.message = scrubText(out.message);
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map((v) =>
        typeof v.value === 'string' ? { ...v, value: scrubText(v.value) } : v,
      ),
    };
  }
  if (out.breadcrumbs) {
    out.breadcrumbs = out.breadcrumbs
      .map((b) => scrubBreadcrumb(b))
      .filter(isBreadcrumb) as E['breadcrumbs'];
  }
  if (out.contexts) {
    out.contexts = Object.fromEntries(
      Object.entries(out.contexts).filter(([k]) => SAFE_CONTEXTS.has(k)),
    ) as E['contexts'];
  }
  return out;
}

function isBreadcrumb<B>(b: B | null): b is B {
  return b !== null;
}

/** Las migas de consola se tiran (pueden traer cualquier cosa); a las demás se les quitan los datos. */
export function scrubBreadcrumb<B extends Breadcrumb>(b: B): B | null {
  if (b.category === 'console') return null;
  const out: B = { ...b };
  delete out.data;
  if (typeof out.message === 'string') out.message = scrubText(out.message);
  return out;
}
