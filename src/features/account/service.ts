import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { toCsv } from '@/lib/csv';
import { todayIn } from '@/lib/finance';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import { txLabel } from '../data/labels';
import type { TransactionRow } from '../data/mappers';
import { clearSecurity } from '../security/pin';

/** Exporta todos los movimientos a CSV y abre el menú de compartir. */
export async function exportCsv(): Promise<void> {
  const [categories, templates] = await Promise.all([
    supabase.from('categories').select('*').then(must),
    supabase.from('expense_templates').select('*').then(must),
  ]);
  const all: TransactionRow[] = [];
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const page = must(
      await supabase
        .from('transactions')
        .select('*')
        .order('date', { ascending: false })
        .range(from, from + PAGE - 1),
    );
    all.push(...page);
    if (page.length < PAGE) break;
  }
  const csv = toCsv(
    all.map((t) => ({
      date: t.date,
      type: t.type,
      status: t.status,
      category: categories.find((c) => c.id === t.category_id)?.name ?? '',
      concept: txLabel(t, templates, categories),
      amount: t.amount,
      note: t.note,
    })),
  );
  const file = new File(Paths.cache, `stabl-movimientos-${todayIn()}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'text/csv',
      dialogTitle: 'Descargar movimientos',
      UTI: 'public.comma-separated-values-text',
    });
  }
}

/** Borra la cuenta y todos sus datos (cascada en la base) y limpia el teléfono. */
export async function deleteAccount(): Promise<void> {
  ok(await supabase.rpc('delete_my_account'));
  await clearSecurity();
  await supabase.auth.signOut();
}
