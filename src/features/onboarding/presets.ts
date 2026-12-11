import type { Frequency, TemplateKind } from '@/lib/finance';
import type { Cents } from '@/lib/money';

export interface PresetExpense {
  key: string;
  name: string;
  categorySlug: string;
  kind: TemplateKind;
  frequency: Frequency | null;
  dueDay: number;
  amount: Cents;
  selected: boolean;
  isSubscription?: boolean;
}

/**
 * Plantilla típica para México (montos editables).
 * Luz, agua y gas son recibos variables: fecha fija, monto que cambia (se estima).
 */
export const PRESET_EXPENSES: PresetExpense[] = [
  {
    key: 'renta',
    name: 'Renta',
    categorySlug: 'vivienda',
    kind: 'fijo',
    frequency: 'mensual',
    dueDay: 1,
    amount: 800000,
    selected: true,
  },
  {
    key: 'luz',
    name: 'Luz CFE',
    categorySlug: 'servicios',
    kind: 'recibo',
    frequency: 'bimestral',
    dueDay: 20,
    amount: 60000,
    selected: true,
  },
  {
    key: 'agua',
    name: 'Agua',
    categorySlug: 'servicios',
    kind: 'recibo',
    frequency: 'mensual',
    dueDay: 10,
    amount: 25000,
    selected: true,
  },
  {
    key: 'gas',
    name: 'Gas',
    categorySlug: 'servicios',
    kind: 'recibo',
    frequency: 'mensual',
    dueDay: 12,
    amount: 35000,
    selected: false,
  },
  {
    key: 'internet',
    name: 'Internet',
    categorySlug: 'internet_celular',
    kind: 'fijo',
    frequency: 'mensual',
    dueDay: 5,
    amount: 50000,
    selected: true,
  },
  {
    key: 'celular',
    name: 'Celular',
    categorySlug: 'internet_celular',
    kind: 'fijo',
    frequency: 'mensual',
    dueDay: 15,
    amount: 30000,
    selected: true,
  },
  {
    key: 'streaming',
    name: 'Streaming',
    categorySlug: 'suscripciones',
    kind: 'fijo',
    frequency: 'mensual',
    dueDay: 18,
    amount: 22000,
    selected: false,
    isSubscription: true,
  },
  {
    key: 'gasolina',
    name: 'Gasolina',
    categorySlug: 'transporte',
    kind: 'variable',
    frequency: null,
    dueDay: 1,
    amount: 120000,
    selected: false,
  },
];
