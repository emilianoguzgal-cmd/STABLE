import {
  firstAnchor,
  isScheduledKind,
  todayIn,
  type Frequency,
  type TemplateKind,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { supabase } from '@/lib/supabase/client';
import { must, ok } from '@/lib/supabase/result';

import type { PeriodRow, Profile, TemplateRow } from './mappers';
import { syncPeriods } from './sync';

// ---------------------------------------------------------------------------
// Plantillas
// ---------------------------------------------------------------------------
export interface TemplateInput {
  kind: TemplateKind;
  name: string;
  amount: Cents;
  categoryId: string | null;
  groupId: string | null;
  frequency: Frequency | null;
  everyNMonths: number | null;
  dueDay: number | null;
  dueDay2: number | null;
  /** Para frecuencias de varios meses: fecha del próximo vencimiento elegida por el usuario */
  nextDueDate: string | null;
  isAutopay: boolean;
}

/** Borra los pendientes generados de una plantilla en el periodo actual para regenerarlos. */
async function clearGeneratedPending(templateId: string, period: PeriodRow | undefined) {
  if (!period) return;
  ok(
    await supabase
      .from('transactions')
      .delete()
      .eq('template_id', templateId)
      .eq('period_id', period.id)
      .eq('status', 'pendiente')
      .gte('date', period.start_date)
      .like('dedupe_key', 'tpl:%'),
  );
}

export async function saveTemplate(args: {
  userId: string;
  profile: Profile;
  currentPeriod: PeriodRow | undefined;
  input: TemplateInput;
  existing?: TemplateRow;
}): Promise<TemplateRow> {
  const { input, existing } = args;
  const today = todayIn(args.profile.timezone);
  const fixed = isScheduledKind(input.kind) && input.frequency !== null;
  let anchor: string | null = null;
  if (fixed && input.frequency) {
    const scheduleChanged =
      !existing ||
      existing.frequency !== input.frequency ||
      existing.due_day !== input.dueDay ||
      existing.every_n_months !== input.everyNMonths ||
      (input.nextDueDate !== null && input.nextDueDate !== existing.anchor_date);
    anchor = scheduleChanged
      ? (input.nextDueDate ?? firstAnchor(input.frequency, input.dueDay ?? 1, today))
      : existing.anchor_date;
  }
  const row = {
    user_id: args.userId,
    kind: input.kind,
    name: input.name.trim(),
    amount: input.amount,
    category_id: input.categoryId,
    group_id: isScheduledKind(input.kind) ? input.groupId : null,
    frequency: fixed ? input.frequency : null,
    every_n_months: fixed && input.frequency === 'cada_n_meses' ? input.everyNMonths : null,
    due_day: fixed ? input.dueDay : null,
    due_day2: fixed && input.frequency === 'quincenal' ? input.dueDay2 : null,
    anchor_date: anchor,
    is_autopay: fixed ? input.isAutopay : false,
    is_active: true,
  };
  const saved = existing
    ? must(
        await supabase
          .from('expense_templates')
          .update(row)
          .eq('id', existing.id)
          .select()
          .single(),
      )
    : must(await supabase.from('expense_templates').insert(row).select().single());

  if (isScheduledKind(saved.kind)) {
    await clearGeneratedPending(saved.id, args.currentPeriod);
    await syncPeriods(args.profile);
  }
  return saved;
}

/** "Borrar" una plantilla: se desactiva para conservar el historial. */
export async function deactivateTemplate(
  template: TemplateRow,
  currentPeriod: PeriodRow | undefined,
): Promise<void> {
  ok(
    await supabase
      .from('expense_templates')
      .update({ is_active: false, group_id: null })
      .eq('id', template.id),
  );
  await clearGeneratedPending(template.id, currentPeriod);
}

// ---------------------------------------------------------------------------
// Grupos
// ---------------------------------------------------------------------------
export async function saveGroup(args: {
  userId: string;
  groupId?: string;
  name: string;
  templateIds: string[];
}): Promise<string> {
  const id = args.groupId
    ? (must(
        await supabase
          .from('expense_groups')
          .update({ name: args.name.trim() })
          .eq('id', args.groupId)
          .select()
          .single(),
      ).id as string)
    : must(
        await supabase
          .from('expense_groups')
          .insert({ user_id: args.userId, name: args.name.trim() })
          .select()
          .single(),
      ).id;
  // Quita a los que ya no están y agrega a los elegidos
  ok(
    await supabase
      .from('expense_templates')
      .update({ group_id: null })
      .eq('group_id', id)
      .not('id', 'in', `(${args.templateIds.join(',') || '00000000-0000-0000-0000-000000000000'})`),
  );
  if (args.templateIds.length > 0) {
    ok(
      await supabase.from('expense_templates').update({ group_id: id }).in('id', args.templateIds),
    );
  }
  return id;
}

/** Deshacer grupo: los gastos vuelven a aparecer sueltos (FK on delete set null). */
export async function deleteGroup(groupId: string): Promise<void> {
  ok(await supabase.from('expense_groups').delete().eq('id', groupId));
}

// ---------------------------------------------------------------------------
// Categorías
// ---------------------------------------------------------------------------
export async function createCategory(args: {
  userId: string;
  name: string;
  icon: string;
  color: string;
}): Promise<void> {
  ok(
    await supabase.from('categories').insert({
      user_id: args.userId,
      name: args.name.trim(),
      icon: args.icon,
      color: args.color,
      sort_order: 50,
    }),
  );
}

export async function updateCategory(
  id: string,
  patch: { name?: string; color?: string; icon?: string; is_hidden?: boolean },
): Promise<void> {
  ok(await supabase.from('categories').update(patch).eq('id', id));
}
