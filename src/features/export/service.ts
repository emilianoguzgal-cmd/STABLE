import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { buildXlsx, type Cell } from '@/lib/export/xlsx';
import { monthLabel, monthReportHtml, monthSummary } from '@/lib/export/report';
import { daysInMonth, formatRate, type ForeignCurrency } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must } from '@/lib/supabase/result';

import { txLabel } from '../data/labels';
import { toFinanceTx, toGoalMovement, type TransactionRow } from '../data/mappers';

/** Exportar (Pro): resumen del mes en PDF y movimientos en Excel, para compartir. */

const TYPE_LABEL: Record<string, string> = {
  gasto: 'Gasto',
  ingreso: 'Ingreso',
  ajuste: 'Ajuste',
};
const STATUS_LABEL: Record<string, string> = {
  pagado: 'Pagado',
  pendiente: 'Pendiente',
  descartado: 'Descartado',
};

const monthRange = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return { start: `${month}-01`, end: `${month}-${daysInMonth(y ?? 2026, m ?? 1)}` };
};

async function loadTransactions(month: string | null): Promise<TransactionRow[]> {
  const all: TransactionRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from('transactions').select('*');
    if (month) {
      const r = monthRange(month);
      q = q.gte('date', r.start).lte('date', r.end);
    }
    const page = must(
      await q
        .order('date', { ascending: true })
        .order('created_at', { ascending: true })
        .range(from, from + PAGE - 1),
    );
    all.push(...page);
    if (page.length < PAGE) break;
  }
  return all;
}

async function loadLookups() {
  const [categories, templates, cards] = await Promise.all([
    supabase.from('categories').select('*').then(must),
    supabase.from('expense_templates').select('*').then(must),
    // Si la tabla de tarjetas aún no existe, se exporta sin el nombre de la tarjeta
    supabase
      .from('credit_cards')
      .select('id, name')
      .then((r) => r.data ?? []),
  ]);
  return { categories, templates, cards };
}

const signed = (t: TransactionRow) => (t.type === 'gasto' ? -t.amount : t.amount);

async function share(uri: string, mimeType: string, UTI: string, dialogTitle: string) {
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(uri, { mimeType, UTI, dialogTitle });
}

/** Web (pruebas en navegador): descarga directa. */
function downloadOnWeb(bytes: Uint8Array, name: string, type: string) {
  const blob = new Blob([bytes as unknown as ArrayBuffer], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Movimientos a Excel: de un mes o todos (`month` null). */
export async function exportExcel(month: string | null): Promise<number> {
  const [txs, { categories, templates, cards }] = await Promise.all([
    loadTransactions(month),
    loadLookups(),
  ]);
  const rows: Cell[][] = txs
    .filter((t) => t.status !== 'descartado')
    .map((t) => [
      t.date,
      TYPE_LABEL[t.type] ?? t.type,
      txLabel(t, templates, categories),
      categories.find((c) => c.id === t.category_id)?.name ?? '',
      STATUS_LABEL[t.status] ?? t.status,
      signed(t),
      t.currency ?? 'MXN',
      t.currency && t.original_amount !== null
        ? (t.type === 'gasto' ? -1 : 1) * t.original_amount
        : null,
      t.fx_rate_micro ? Number(formatRate(t.fx_rate_micro)) : null,
      t.card_id ? (cards.find((c) => c.id === t.card_id)?.name ?? 'Tarjeta') : '',
      t.msi_months ?? null,
      t.note ?? '',
    ]);
  const bytes = buildXlsx([
    {
      name: month ? monthLabel(month) : 'Movimientos',
      columns: [
        { header: 'Fecha', kind: 'date', width: 12 },
        { header: 'Tipo', kind: 'text', width: 10 },
        { header: 'Concepto', kind: 'text', width: 28 },
        { header: 'Categoría', kind: 'text', width: 18 },
        { header: 'Estado', kind: 'text', width: 11 },
        { header: 'Monto (MXN)', kind: 'money', width: 14 },
        { header: 'Moneda', kind: 'text', width: 8 },
        { header: 'Monto original', kind: 'money', width: 14 },
        { header: 'Tipo de cambio', kind: 'number', width: 13 },
        { header: 'Tarjeta', kind: 'text', width: 14 },
        { header: 'MSI', kind: 'number', width: 6 },
        { header: 'Nota', kind: 'text', width: 30 },
      ],
      rows,
    },
  ]);
  const name = `stabl-movimientos-${month ?? 'todo'}.xlsx`;
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (Platform.OS === 'web') {
    downloadOnWeb(bytes, name, mime);
    return rows.length;
  }
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  await share(file.uri, mime, 'org.openxmlformats.spreadsheetml.sheet', 'Movimientos en Excel');
  return rows.length;
}

/** Resumen del mes en PDF. */
export async function exportMonthPdf(month: string, accent: string): Promise<void> {
  const [txs, { categories, templates }, movements] = await Promise.all([
    loadTransactions(month),
    loadLookups(),
    supabase.from('goal_movements').select('*').then(must),
  ]);
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'Sin categoría';
  const visible = txs.filter((t) => t.status !== 'descartado');
  const html = monthReportHtml({
    month,
    accent,
    summary: monthSummary({
      transactions: visible.map(toFinanceTx),
      goalMovements: movements.map(toGoalMovement),
      month,
      categoryName: catName,
    }),
    movements: visible.map((t) => ({
      date: t.date,
      concept:
        txLabel(t, templates, categories) +
        (t.currency && t.original_amount !== null
          ? ` (${t.currency as ForeignCurrency} ${(t.original_amount / 100).toFixed(2)})`
          : '') +
        (t.status === 'pendiente' ? ' · pendiente' : ''),
      category: t.category_id ? catName(t.category_id) : '',
      amount: signed(t),
    })),
  });
  if (Platform.OS === 'web') {
    // En web, expo-print abre el diálogo de imprimir (ahí se guarda como PDF)
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  // Nombre legible al compartir
  const named = new File(Paths.cache, `stabl-resumen-${month}.pdf`);
  if (named.exists) named.delete();
  new File(uri).move(named);
  await share(named.uri, 'application/pdf', 'com.adobe.pdf', 'Resumen del mes');
}
