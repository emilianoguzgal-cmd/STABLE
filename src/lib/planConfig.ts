/**
 * Configuración de planes de STABL: el ÚNICO lugar con los límites del plan gratis,
 * las funciones Pro y los precios. Cambiar un límite = cambiar un número aquí.
 */
import type { Cents } from './money';

export type Plan = 'free' | 'pro';

/** Límites del plan gratis. */
export const FREE_LIMITS = {
  /** Metas activas (no archivadas) que puede tener el plan gratis. */
  maxActiveGoals: 1,
  /** Grupos compartidos activos (creados o a los que entraste). */
  maxActiveGroups: 1,
} as const;

/** "1 meta activa" / "3 metas activas", según el límite gratis. */
export function freeGoalsLabel(n: number = FREE_LIMITS.maxActiveGoals): string {
  return n === 1 ? '1 meta activa' : `${n} metas activas`;
}

/** Precios (centavos, MXN) y días de prueba. Solo se muestran: aún no hay cobro real. */
export const PRO_PRICING = {
  monthly: 5900 as Cents,
  yearly: 49900 as Cents,
  trialDays: 14,
} as const;

export interface ProFeatureInfo {
  title: string;
  description: string;
  /** Nombre de ícono de Ionicons */
  icon: string;
}

/** Todo lo de las secciones 3 a 8 del plan Pro. */
export const PRO_FEATURES = {
  tarjetas: {
    title: 'Tarjetas y MSI',
    description: 'Cortes, fechas de pago y meses sin intereses en un solo lugar.',
    icon: 'card-outline',
  },
  meAlcanza: {
    title: '¿Me alcanza?',
    description: 'Antes de comprar, ve cómo queda tu Saldo libre.',
    icon: 'calculator-outline',
  },
  proyeccion: {
    title: 'Proyección',
    description: 'Te avisamos si a este ritmo te quedas sin dinero antes de cobrar.',
    icon: 'trending-down-outline',
  },
  gastosAnuales: {
    title: 'Gastos anuales',
    description: 'Predial, seguro o refrendo: apartas un poco cada periodo.',
    icon: 'calendar-number-outline',
  },
  reparto: {
    title: 'Aguinaldo y PTU',
    description: 'Te proponemos cómo repartirlo y lo apartas con un toque.',
    icon: 'gift-outline',
  },
  metasIlimitadas: {
    title: 'Metas ilimitadas',
    description: `En Gratis tienes hasta ${freeGoalsLabel()}.`,
    icon: 'flag-outline',
  },
  analisis: {
    title: 'Análisis',
    description: 'Tendencia de 6 meses, qué cambió y cuánto esperar de tus recibos.',
    icon: 'stats-chart-outline',
  },
  multimoneda: {
    title: 'Dólares y euros',
    description: 'Registra en USD o EUR con el tipo de cambio de Banxico.',
    icon: 'globe-outline',
  },
  exportar: {
    title: 'PDF y Excel',
    description: 'Resumen del mes en PDF y movimientos en Excel.',
    icon: 'document-text-outline',
  },
  temas: {
    title: 'Temas e íconos',
    description: 'Elige colores para la app e íconos para tus categorías.',
    icon: 'color-palette-outline',
  },
  compartidasPro: {
    title: 'Compartidos Pro',
    description: 'Grupos ilimitados, partes desiguales e historial del grupo.',
    icon: 'people-outline',
  },
} as const satisfies Record<string, ProFeatureInfo>;

export type ProFeature = keyof typeof PRO_FEATURES;

export function hasFeature(plan: Plan, _feature: ProFeature): boolean {
  return plan === 'pro';
}

export function canAddGoal(plan: Plan, activeGoals: number): boolean {
  return plan === 'pro' || activeGoals < FREE_LIMITS.maxActiveGoals;
}

/** Los grupos que ya tienes nunca se bloquean; solo se limita entrar o crear uno más. */
export function canAddGroup(plan: Plan, activeGroups: number): boolean {
  return plan === 'pro' || activeGroups < FREE_LIMITS.maxActiveGroups;
}

export function remainingFreeGoals(activeGoals: number): number {
  return Math.max(0, FREE_LIMITS.maxActiveGoals - activeGoals);
}

/** Cuánto se ahorra pagando al año en lugar de mes a mes. */
export function yearlySavings(): Cents {
  return PRO_PRICING.monthly * 12 - PRO_PRICING.yearly;
}
