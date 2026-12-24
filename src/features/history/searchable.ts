import type { SearchableTx } from '@/lib/finance';

import { txLabel } from '../data/labels';
import type { Category, TemplateRow, TransactionRow } from '../data/mappers';

/** Movimiento de la base → lo que necesita la búsqueda (nombre y categoría ya resueltos). */
export function toSearchable(
  tx: TransactionRow,
  templates: readonly TemplateRow[],
  categories: readonly Category[],
): SearchableTx & { row: TransactionRow } {
  return {
    id: tx.id,
    date: tx.date,
    amount: tx.amount,
    type: tx.type,
    status: tx.status,
    note: tx.note,
    categoryId: tx.category_id,
    templateId: tx.template_id,
    cardId: tx.card_id,
    cardKind: tx.card_kind,
    currency: tx.currency,
    label: txLabel(tx, templates, categories),
    categoryName: categories.find((c) => c.id === tx.category_id)?.name ?? null,
    row: tx,
  };
}

export function templateKindsOf(templates: readonly TemplateRow[]): Record<string, string> {
  return Object.fromEntries(templates.map((t) => [t.id, t.kind]));
}
