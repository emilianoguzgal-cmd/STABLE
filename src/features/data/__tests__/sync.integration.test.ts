/**
 * Prueba de integración contra Supabase local (npx supabase start).
 * Se corre con: npm run test:integration
 * Verifica que abrir la app muchas veces NO duplica periodos ni transacciones.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';

import { finishClosing, loadClosingState } from '@/features/closing/service';
import { saveTemplate } from '@/features/data/mutations';
import { updateIncomeAndPeriod } from '@/features/data/profileMutations';
import { syncPeriods } from '@/features/data/sync';
import { PRESET_EXPENSES } from '@/features/onboarding/presets';
import { saveOnboarding } from '@/features/onboarding/save';
import type { Database } from '@/lib/supabase/database.types';

const RUN = process.env.STABL_INTEGRATION === '1';

function readEnv(): Record<string, string> {
  try {
    const text = readFileSync(join(__dirname, '../../../../.env'), 'utf8');
    return Object.fromEntries(
      text
        .split('\n')
        .filter((l) => l.includes('=') && !l.startsWith('#'))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
    );
  } catch {
    return {};
  }
}

jest.mock('@/lib/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createClient: mockCreate } = require('@supabase/supabase-js');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('path');
  let url = 'http://127.0.0.1:54321';
  let key = 'x';
  try {
    const text: string = fs.readFileSync(path.join(__dirname, '../../../../.env'), 'utf8');
    for (const line of text.split('\n')) {
      if (line.startsWith('EXPO_PUBLIC_SUPABASE_ANON_KEY='))
        key = line.split('=')[1]?.trim() ?? key;
    }
  } catch {
    // sin .env
  }
  return {
    supabase: mockCreate(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
});

const d = RUN ? describe : describe.skip;

d('sincronización idempotente (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let userId = '';

  beforeAll(async () => {
    const env = readEnv();
    expect(env.EXPO_PUBLIC_SUPABASE_ANON_KEY).toBeTruthy();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const email = `int-${Date.now()}@stabl.test`;
    const { data, error } = await client.auth.signUp({ email, password: 'prueba12345' });
    if (error) throw error;
    userId = data.user?.id ?? '';
    expect(userId).not.toBe('');
  });

  afterAll(async () => {
    await client.rpc('delete_my_account');
  });

  it('onboarding + 10 aperturas no duplican nada', async () => {
    const profile = await saveOnboarding(userId, {
      incomeType: 'fijo',
      incomeAmount: 1_000_000,
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
      expenses: PRESET_EXPENSES.map((e) => ({ ...e, selected: true })),
      goal: { name: 'Fondo', target: 500_000, targetDate: null },
    });

    const count = async () => {
      const [p, t] = await Promise.all([
        client.from('periods').select('id', { count: 'exact', head: true }),
        client.from('transactions').select('id', { count: 'exact', head: true }),
      ]);
      return { periods: p.count ?? -1, txs: t.count ?? -1 };
    };

    const first = await count();
    expect(first.periods).toBe(1);
    expect(first.txs).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 10; i++) await syncPeriods(profile);
    expect(await count()).toEqual(first);

    const income = await client.from('transactions').select('*').eq('type', 'ingreso');
    expect(income.data).toHaveLength(1);
    expect(income.data?.[0]?.amount).toBe(1_000_000);

    // Repetir el onboarding (p. ej. si se cerró la app a medias) tampoco duplica
    await saveOnboarding(userId, {
      incomeType: 'fijo',
      incomeAmount: 1_000_000,
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
      expenses: PRESET_EXPENSES.map((e) => ({ ...e, selected: true })),
      goal: null,
    });
    const templates = await client.from('expense_templates').select('id');
    expect(templates.data).toHaveLength(PRESET_EXPENSES.length);
  });

  it('un periodo futuro genera su ingreso y pendientes una sola vez', async () => {
    const profile = (await client.from('profiles').select('*').single()).data;
    if (!profile) throw new Error('sin perfil');
    const future = new Date(Date.now() + 20 * 86_400_000);
    for (let i = 0; i < 5; i++) await syncPeriods(profile, future);
    const periods = await client.from('periods').select('id');
    expect(periods.data?.length).toBeGreaterThanOrEqual(2);
    const income = await client.from('transactions').select('period_id').eq('type', 'ingreso');
    const perPeriod = new Set(income.data?.map((r) => r.period_id));
    expect(perPeriod.size).toBe(income.data?.length);
  });

  it('editar una plantilla regenera sus pendientes sin duplicar', async () => {
    const profile = (await client.from('profiles').select('*').single()).data;
    if (!profile) throw new Error('sin perfil');
    const today = new Date().toISOString().slice(0, 10);
    const period = (
      await client
        .from('periods')
        .select('*')
        .lte('start_date', today)
        .order('start_date', { ascending: false })
        .limit(1)
    ).data?.[0];
    const input = {
      kind: 'fijo' as const,
      name: 'Gym semanal',
      amount: 15_000,
      categoryId: null,
      groupId: null,
      frequency: 'semanal' as const,
      everyNMonths: null,
      dueDay: 1,
      dueDay2: null,
      nextDueDate: null,
      isAutopay: false,
    };
    const tpl = await saveTemplate({ userId, profile, currentPeriod: period, input });
    const countFor = async () =>
      (await client.from('transactions').select('id,amount').eq('template_id', tpl.id)).data ?? [];
    const before = await countFor();
    expect(before.length).toBeGreaterThanOrEqual(1);
    await saveTemplate({
      userId,
      profile,
      currentPeriod: period,
      input: { ...input, amount: 20_000 },
      existing: tpl,
    });
    await saveTemplate({
      userId,
      profile,
      currentPeriod: period,
      input: { ...input, amount: 20_000 },
      existing: tpl,
    });
    const after = await countFor();
    expect(after.length).toBe(before.length);
    expect(after.every((t) => t.amount === 20_000)).toBe(true);
  });

  it('cambiar ingreso y periodo no duplica el ingreso fijo', async () => {
    const profile = (await client.from('profiles').select('*').single()).data;
    if (!profile) throw new Error('sin perfil');
    for (let i = 0; i < 3; i++) {
      await updateIncomeAndPeriod({
        profile: (await client.from('profiles').select('*').single()).data ?? profile,
        incomeType: 'fijo',
        incomeAmount: 2_000_000,
        period: { type: 'mensual', startDay: 1 },
      });
    }
    const today = new Date().toISOString().slice(0, 10);
    const cur = (
      await client.from('periods').select('*').lte('start_date', today).gte('end_date', today)
    ).data;
    expect(cur).toHaveLength(1);
    const income = await client
      .from('transactions')
      .select('amount')
      .eq('type', 'ingreso')
      .eq('period_id', cur?.[0]?.id ?? '');
    expect(income.data).toEqual([{ amount: 2_000_000 }]);
    // Regresa a quincenal para las siguientes pruebas
    await updateIncomeAndPeriod({
      profile: (await client.from('profiles').select('*').single()).data ?? profile,
      incomeType: 'fijo',
      incomeAmount: 1_000_000,
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
    });
  });

  it('el cierre es idempotente: el sobrante se aplica una sola vez', async () => {
    const profile = (await client.from('profiles').select('*').single()).data;
    if (!profile) throw new Error('sin perfil');
    // Simula abrir la app ~35 días después: hay periodos anteriores por cerrar
    const future = new Date(Date.now() + 35 * 86_400_000);
    await syncPeriods(profile, future);
    const state = await loadClosingState(profile, future);
    expect(state).not.toBeNull();
    if (!state) return;
    expect(state.oldPeriods.length).toBeGreaterThanOrEqual(1);
    const first = await finishClosing({ userId, state, choice: 'sumar', goalId: null });
    const second = await finishClosing({ userId, state, choice: 'sumar', goalId: null });
    expect(first.applied).toBe(true);
    expect(second.applied).toBe(false);
    const cur = (await client.from('periods').select('*').eq('id', state.current.id).single()).data;
    expect(cur?.carryover_amount).toBe(state.current.carryover_amount + state.carryover);
    expect(await loadClosingState(profile, future)).toBeNull();
  });
});

// Evita "suite sin pruebas" cuando no se corre la integración
it('integración configurada', () => {
  expect(typeof createClient).toBe('function');
});
