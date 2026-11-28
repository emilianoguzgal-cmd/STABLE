import { centsToInput, type Cents } from './money';

export interface CsvTransaction {
  date: string;
  type: 'ingreso' | 'gasto' | 'ajuste';
  status: 'pendiente' | 'pagado' | 'descartado';
  category: string;
  concept: string;
  amount: Cents;
  note: string | null;
}

const TYPE_LABEL = { ingreso: 'Ingreso', gasto: 'Gasto', ajuste: 'Ajuste' } as const;
const STATUS_LABEL = {
  pendiente: 'Pendiente',
  pagado: 'Pagado',
  descartado: 'Descartado',
} as const;

function cell(raw: string): string {
  // Evita que Excel interprete fórmulas
  const v = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

/**
 * CSV de movimientos. Montos en pesos con punto decimal (sin floats: se arma desde centavos).
 * Gastos en negativo, ingresos en positivo, ajustes con su signo.
 */
export function toCsv(rows: readonly CsvTransaction[]): string {
  const header = ['Fecha', 'Tipo', 'Estado', 'Categoría', 'Concepto', 'Monto (MXN)', 'Nota'];
  const lines = rows.map((r) => {
    const signed = r.type === 'gasto' ? -r.amount : r.amount;
    return [
      r.date,
      TYPE_LABEL[r.type],
      STATUS_LABEL[r.status],
      cell(r.category),
      cell(r.concept),
      centsToInput(signed),
      cell(r.note ?? ''),
    ].join(',');
  });
  // BOM para que Excel abra bien los acentos
  return `﻿${[header.join(','), ...lines].join('\r\n')}\r\n`;
}
