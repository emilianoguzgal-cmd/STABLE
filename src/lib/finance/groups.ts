import { sumCents, type Cents } from '../money';
import type { FinanceTemplate, FinanceTransaction, ISODate } from './types';

export interface ExpenseGroupLite {
  id: string;
  name: string;
}

export type UpcomingRow =
  | { kind: 'single'; date: ISODate; item: FinanceTransaction }
  | {
      kind: 'group';
      date: ISODate;
      groupId: string;
      name: string;
      total: Cents;
      pendingCount: number;
      items: FinanceTransaction[];
    };

/**
 * Próximos pagos: pendientes sueltos + grupos (una fila con la suma y cuántos faltan).
 * Ordenado por fecha; el grupo usa su fecha más próxima.
 */
export function buildUpcoming(
  pending: readonly FinanceTransaction[],
  templates: readonly FinanceTemplate[],
  groups: readonly ExpenseGroupLite[],
): UpcomingRow[] {
  const groupOfTemplate = new Map<string, string>();
  const groupIds = new Set(groups.map((g) => g.id));
  for (const t of templates) {
    if (t.groupId && groupIds.has(t.groupId)) groupOfTemplate.set(t.id, t.groupId);
  }

  const singles: UpcomingRow[] = [];
  const byGroup = new Map<string, FinanceTransaction[]>();
  const sorted = [...pending]
    .filter((t) => t.type === 'gasto' && t.status === 'pendiente')
    .sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? -1 : 1));

  for (const tx of sorted) {
    const gid = tx.templateId ? groupOfTemplate.get(tx.templateId) : undefined;
    if (gid) {
      const list = byGroup.get(gid) ?? [];
      list.push(tx);
      byGroup.set(gid, list);
    } else {
      singles.push({ kind: 'single', date: tx.date, item: tx });
    }
  }

  const groupRows: UpcomingRow[] = groups.flatMap((g) => {
    const items = byGroup.get(g.id);
    if (!items || items.length === 0) return [];
    const first = items[0];
    if (!first) return [];
    return [
      {
        kind: 'group' as const,
        date: first.date,
        groupId: g.id,
        name: g.name,
        total: sumCents(items.map((i) => i.amount)),
        pendingCount: items.length,
        items,
      },
    ];
  });

  return [...singles, ...groupRows].sort((a, b) =>
    a.date === b.date
      ? a.kind === b.kind
        ? 0
        : a.kind === 'group'
          ? 1
          : -1
      : a.date < b.date
        ? -1
        : 1,
  );
}
