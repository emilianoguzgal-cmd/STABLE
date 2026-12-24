/**
 * Guía de bienvenida a Pro: un paso por función, con "Probar" que lleva a su pantalla. Sin React.
 */
import type { Plan, ProFeature } from '@/lib/planConfig';

export interface ProGuideStep {
  feature: ProFeature;
  /** Pantalla a la que lleva "Probar" */
  route: string;
  /** Frase propia si la de planConfig no dice para qué sirve */
  text?: string;
}

export function stepText(step: ProGuideStep, description: string): string {
  return step.text ?? description;
}

/** En el orden del megaprompt. */
export const PRO_GUIDE_STEPS: readonly ProGuideStep[] = [
  { feature: 'tarjetas', route: '/tarjetas' },
  { feature: 'meAlcanza', route: '/me-alcanza' },
  { feature: 'gastosAnuales', route: '/anuales' },
  { feature: 'reparto', route: '/reparto' },
  {
    feature: 'metasIlimitadas',
    route: '/meta/nueva',
    text: 'Ahorra para todo lo que quieras, sin límite de metas.',
  },
  { feature: 'analisis', route: '/analisis' },
  { feature: 'multimoneda', route: '/agregar' },
  { feature: 'exportar', route: '/exportar' },
  { feature: 'temas', route: '/config/categorias' },
  { feature: 'compartidasPro', route: '/compartidos' },
];

/**
 * ¿Abrir la guía? Al pasar de Gratis a Pro, siempre.
 * Al abrir la app ya siendo Pro (p. ej. pagó en otro lado), solo si nunca la vio.
 */
export function shouldOpenProGuide(args: { prev: Plan | null; now: Plan; seen: boolean }): boolean {
  if (args.now !== 'pro') return false;
  if (args.prev === 'free') return true;
  return args.prev === null && !args.seen;
}

export const PRO_GUIDE_SEEN_KEY = 'stabl.proGuide.seen';
