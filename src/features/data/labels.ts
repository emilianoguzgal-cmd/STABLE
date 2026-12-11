import type { Category, TemplateRow, TransactionRow } from './mappers';

const INCOME_LABELS: Record<string, string> = {
  fijo: 'Ingreso',
  variable: 'Ingreso',
  bono: 'Bono',
  aguinaldo: 'Aguinaldo',
  ptu: 'PTU',
  venta: 'Venta',
  freelance: 'Freelance',
  otro: 'Ingreso extra',
};

/** Nombre a mostrar de un movimiento (plantilla, nota o categoría). */
export function txLabel(
  tx: TransactionRow,
  templates: readonly TemplateRow[],
  categories: readonly Category[],
): string {
  if (tx.type === 'ajuste') return tx.note ?? 'Ajuste de saldo';
  if (tx.type === 'ingreso') {
    const base = INCOME_LABELS[tx.income_tag ?? 'otro'] ?? 'Ingreso';
    return tx.note ? `${base} · ${tx.note}` : base;
  }
  const t = tx.template_id ? templates.find((x) => x.id === tx.template_id) : undefined;
  if (t && t.kind !== 'variable') return t.name;
  if (tx.note) return tx.note;
  if (t) return t.name;
  return categories.find((c) => c.id === tx.category_id)?.name ?? 'Gasto';
}

export function categoryOf(
  tx: Pick<TransactionRow, 'category_id'>,
  categories: readonly Category[],
): Category | undefined {
  return categories.find((c) => c.id === tx.category_id);
}
