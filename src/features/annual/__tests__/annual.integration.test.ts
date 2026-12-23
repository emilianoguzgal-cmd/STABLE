/**
 * Integración Pro: gastos anuales y reparto (Supabase local, npm run test:integration).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';

import { applySplit } from '@/features/goals/split';
import { saveOnboarding } from '@/features/onboarding/save';
import { splitExtra, DEFAULT_SPLIT } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

import { moveAnnual, payAnnual, saveAnnual } from '../service';

const RUN = process.env.STABL_INTEGRATION === '1';

function localKey(): string {
  try {
    const text = readFileSync(join(__dirname, '../../../../.env'), 'utf8');
    for (const line of text.split('\n')) {
      if (line.startsWith('SUPABASE_LOCAL_ANON_KEY=')) return line.split('=')[1]?.trim() ?? '';
    }
  } catch {
    // sin .env
  }
  return '';
}

jest.mock('@/lib/supabase/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createClient: mockCreate } = require('@supabase/supabase-js');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('fs');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const path = require('path');
  let key = 'x';
  try {
    const text: string = fs.readFileSync(path.join(__dirname, '../../../../.env'), 'utf8');
    for (const line of text.split('\n')) {
      if (line.startsWith('SUPABASE_LOCAL_ANON_KEY=')) key = line.split('=')[1]?.trim() ?? key;
    }
  } catch {
    // sin .env
  }
  return {
    supabase: mockCreate('http://127.0.0.1:54321', key, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
});

const d = RUN ? describe : describe.skip;

d('Pro: gastos anuales y reparto (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let userId = '';
  let periodId = '';

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const a = await client.auth.signUp({
      email: `anual-${Date.now()}@stabl.test`,
      password: 'prueba12345',
    });
    if (a.error) throw a.error;
    userId = a.data.user?.id ?? '';
    await saveOnboarding(userId, {
      incomeType: 'fijo',
      incomeAmount: pesos(10000),
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
      expenses: [],
      goal: null,
    });
    periodId = (await client.from('periods').select('id').limit(1).single()).data?.id ?? '';
  });

  afterAll(async () => {
    await client.rpc('delete_my_account');
  });

  it('apartar, no usar más de lo apartado y pagar con lo apartado', async () => {
    await saveAnnual(userId, null, {
      name: 'Predial',
      amount: pesos(6000),
      dueDate: '2027-03-15',
      categoryId: null,
    });
    const row = (await client.from('annual_expenses').select('*').single()).data;
    if (!row) throw new Error('sin gasto anual');
    await moveAnnual({ userId, expenseId: row.id, periodId, amount: pesos(1000) });
    await expect(
      moveAnnual({ userId, expenseId: row.id, periodId, amount: -pesos(1500) }),
    ).rejects.toThrow();

    await payAnnual({
      userId,
      periodId,
      expense: row,
      amountPaid: pesos(6200),
      saved: pesos(1000),
      date: '2026-12-20',
    });
    const after = (await client.from('annual_expenses').select('*').single()).data;
    expect(after?.due_date).toBe('2028-03-15');
    const net = (await client.from('annual_set_asides').select('amount')).data ?? [];
    expect(net.reduce((a, r) => a + r.amount, 0)).toBe(0);
    const tx = (await client.from('transactions').select('*').eq('note', 'Predial')).data ?? [];
    expect(tx[0]?.amount).toBe(pesos(6200));
  });

  it('RLS: otro usuario no ve los gastos anuales', async () => {
    const other = createClient<Database>('http://127.0.0.1:54321', localKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const b = await other.auth.signUp({
      email: `otro-anual-${Date.now()}@stabl.test`,
      password: 'prueba12345',
    });
    if (b.error) throw b.error;
    expect((await other.from('annual_expenses').select('*')).data).toEqual([]);
    expect((await other.from('annual_set_asides').select('*')).data).toEqual([]);
    await other.rpc('delete_my_account');
  });

  it('reparto: crea las metas y aparta cada parte', async () => {
    const amounts = splitExtra(pesos(10000), DEFAULT_SPLIT);
    await applySplit({ userId, periodId, amounts, goalId: null });
    const goals = (await client.from('goals').select('id, name')).data ?? [];
    expect(goals.map((g) => g.name).sort()).toEqual(
      ['Colchón', 'Mis metas', 'Para tarjetas y deudas'].sort(),
    );
    const movs = (await client.from('goal_movements').select('amount')).data ?? [];
    expect(movs.reduce((a, m) => a + m.amount, 0)).toBe(pesos(9000));
    // Repetir no duplica metas (las reutiliza)
    await applySplit({ userId, periodId, amounts, goalId: null });
    expect((await client.from('goals').select('id')).data).toHaveLength(3);
  });
});
