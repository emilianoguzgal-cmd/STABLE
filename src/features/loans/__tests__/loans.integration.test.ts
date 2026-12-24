/**
 * Préstamos contra Supabase local (npm run test:integration):
 * casos del megaprompt en la base, sin internet, tope de abonos y RLS.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { onlineManager } from '@tanstack/react-query';
import { readFileSync } from 'fs';
import { join } from 'path';

import { loadPeriodSummary } from '@/features/data/loadSummary';
import type { PeriodRow, Profile } from '@/features/data/mappers';
import { flushNow, outbox } from '@/features/offline/runtime';
import { saveOnboarding } from '@/features/onboarding/save';
import { loanTotals } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

import { addLoanPayment, createLoan, toLoan, toLoanPayment } from '../data';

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

d('préstamos (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let userId = '';
  let profile: Profile;
  let period: PeriodRow;

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const a = await client.auth.signUp({
      email: `prestamos-${Date.now()}@stabl.test`,
      password: 'prueba12345',
    });
    if (a.error) throw a.error;
    userId = a.data.user?.id ?? '';
    // Quincena de $6,000 y sin gastos: En tu cuenta = $6,000
    await saveOnboarding(userId, {
      incomeType: 'fijo',
      incomeAmount: pesos(6000),
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
      expenses: [],
      goal: null,
    });
    profile = (await client.from('profiles').select('*').single()).data as Profile;
    period = (await client.from('periods').select('*').order('start_date').limit(1).single())
      .data as PeriodRow;
  });

  afterAll(async () => {
    onlineManager.setOnline(true);
    await outbox.clear();
    await client.rpc('delete_my_account');
  });

  async function totals() {
    const loans = ((await client.from('loans').select('*')).data ?? []).map(toLoan);
    const pays = ((await client.from('loan_payments').select('*')).data ?? []).map(toLoanPayment);
    return loanTotals(loans, pays);
  }

  it('prestar $500 con $6,000 deja $5,500; abono de $200 deja $5,700 (sin internet)', async () => {
    const before = await loadPeriodSummary(profile, period);
    expect(before.tengo).toBe(pesos(6000));

    onlineManager.setOnline(false);
    const loan = await createLoan({
      userId,
      periodId: period.id,
      direction: 'le_preste',
      person: 'Juan',
      amount: pesos(500),
      date: period.start_date,
      dueDate: null,
      note: null,
    });
    await addLoanPayment({
      userId,
      periodId: period.id,
      loanId: loan.id,
      amount: pesos(200),
      date: period.start_date,
    });
    expect(outbox.size).toBe(2);
    expect((await client.from('loans').select('id')).data).toEqual([]);

    onlineManager.setOnline(true);
    await flushNow();
    expect(outbox.size).toBe(0);

    const after = await loadPeriodSummary(profile, period);
    expect(after.tengo).toBe(pesos(5700));
    expect(after.income).toBe(pesos(6000));
    expect(after.paidExpenses).toBe(0);
    expect(after.saldoLibre).toBe(after.tengo - after.comprometido);
    expect((await totals()).teDeben).toBe(pesos(300));
  });

  it('no deja abonar más de lo prestado', async () => {
    const loan = await createLoan({
      userId,
      periodId: period.id,
      direction: 'me_prestaron',
      person: 'Mamá',
      amount: pesos(300),
      date: period.start_date,
      dueDate: null,
      note: null,
    });
    const res = await client.from('loan_payments').insert({
      user_id: userId,
      period_id: period.id,
      loan_id: loan.id,
      amount: pesos(301),
      date: period.start_date,
    });
    expect(res.error?.message).toMatch(/no pueden pasar/);
    expect((await totals()).debes).toBe(pesos(300));
    // Me prestaron $300: entra a la cuenta (5,700 + 300)
    expect((await loadPeriodSummary(profile, period)).tengo).toBe(pesos(6000));
  });

  it('RLS: otro usuario no ve ni toca los préstamos', async () => {
    const other = createClient<Database>('http://127.0.0.1:54321', localKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const b = await other.auth.signUp({
      email: `otro-prestamos-${Date.now()}@stabl.test`,
      password: 'prueba12345',
    });
    if (b.error) throw b.error;
    expect((await other.from('loans').select('*')).data).toEqual([]);
    expect((await other.from('loan_payments').select('*')).data).toEqual([]);
    const mine = (await client.from('loans').select('id')).data ?? [];
    await other
      .from('loans')
      .delete()
      .eq('id', mine[0]?.id ?? '');
    expect((await client.from('loans').select('id')).data).toHaveLength(mine.length);
    // Tampoco puede insertar a nombre de otro
    const forged = await other.from('loans').insert({
      user_id: userId,
      period_id: period.id,
      direction: 'le_preste',
      person: 'X',
      amount: 100,
      date: period.start_date,
    });
    expect(forged.error).not.toBeNull();
    await other.rpc('delete_my_account');
  });
});
