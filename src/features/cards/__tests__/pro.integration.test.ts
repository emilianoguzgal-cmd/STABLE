/**
 * Integración Pro contra Supabase local (npm run test:integration):
 * RLS, restricciones de la base y el flujo real de guardar y leer.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { join } from 'path';

import { saveOnboarding } from '@/features/onboarding/save';
import { buildStatements, cardDuesForPeriod } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

import { payStatement, saveCard, toCardPayment, toCardPurchase, toCreditCard } from '../service';

const RUN = process.env.STABL_INTEGRATION === '1';
const URL = 'http://127.0.0.1:54321';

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

d('Pro: tarjetas y MSI (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let other: SupabaseClient<Database>;
  let userId = '';
  let periodId = '';

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const a = await client.auth.signUp({
      email: `pro-${Date.now()}@stabl.test`,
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
    const p = await client.from('periods').select('id').limit(1).single();
    periodId = p.data?.id ?? '';

    other = createClient<Database>(URL, localKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const b = await other.auth.signUp({
      email: `otro-${Date.now()}@stabl.test`,
      password: 'prueba12345',
    });
    if (b.error) throw b.error;
  });

  afterAll(async () => {
    await client.rpc('delete_my_account');
    await other.rpc('delete_my_account');
  });

  it('guarda la tarjeta, compras a MSI y el pago; los estados salen como en las reglas', async () => {
    await saveCard(userId, null, {
      name: 'Oro',
      bank: 'Banco',
      cutDay: 10,
      dueDay: 30,
      creditLimit: pesos(50000),
    });
    const cardRow = (await client.from('credit_cards').select('*').single()).data;
    expect(cardRow?.cut_day).toBe(10);
    if (!cardRow) throw new Error('sin tarjeta');

    const insert = (amount: number, date: string, msi: number | null) =>
      client.from('transactions').insert({
        user_id: userId,
        period_id: periodId,
        type: 'gasto',
        amount,
        status: 'pagado',
        date,
        card_id: cardRow.id,
        card_kind: 'compra',
        msi_months: msi,
      });
    expect((await insert(pesos(1000), '2026-12-05', null)).error).toBeNull();
    expect((await insert(pesos(500), '2026-12-12', null)).error).toBeNull();
    expect((await insert(pesos(9000), '2026-12-05', 12)).error).toBeNull();

    await payStatement({
      userId,
      periodId,
      card: cardRow,
      statementCut: '2026-12-10',
      amount: pesos(1000),
      categoryId: null,
      date: '2026-12-28',
    });

    const rows = (await client.from('transactions').select('*').not('card_id', 'is', null)).data;
    const purchases = (rows ?? []).map(toCardPurchase).filter((x) => x !== null);
    const payments = (rows ?? []).map(toCardPayment).filter((x) => x !== null);
    expect(purchases).toHaveLength(3);
    expect(payments).toHaveLength(1);

    const card = toCreditCard(cardRow);
    const statements = buildStatements(card, purchases, payments, '2026-12-28');
    const dec = statements.find((s) => s.cutDate === '2026-12-10');
    const jan = statements.find((s) => s.cutDate === '2027-01-10');
    expect(dec?.total).toBe(pesos(1750));
    expect(dec?.carry).toBe(pesos(750));
    expect(jan?.total).toBe(pesos(2000));
    const dues = cardDuesForPeriod([{ card, statements }], {
      start: '2027-01-16',
      end: '2027-01-31',
    });
    expect(dues[0]?.amount).toBe(pesos(2000));
  });

  it('la base rechaza movimientos de tarjeta incompletos', async () => {
    const cardRow = (await client.from('credit_cards').select('*').single()).data;
    if (!cardRow) throw new Error('sin tarjeta');
    // pago sin estado de cuenta
    const r1 = await client.from('transactions').insert({
      user_id: userId,
      period_id: periodId,
      type: 'gasto',
      amount: 100,
      date: '2026-12-20',
      card_id: cardRow.id,
      card_kind: 'pago',
    });
    expect(r1.error).not.toBeNull();
    // MSI sin tarjeta
    const r2 = await client.from('transactions').insert({
      user_id: userId,
      period_id: periodId,
      type: 'gasto',
      amount: 100,
      date: '2026-12-20',
      msi_months: 3,
    });
    expect(r2.error).not.toBeNull();
    // tarjeta en un ingreso
    const r3 = await client.from('transactions').insert({
      user_id: userId,
      period_id: periodId,
      type: 'ingreso',
      income_tag: 'bono',
      amount: 100,
      date: '2026-12-20',
      card_id: cardRow.id,
      card_kind: 'compra',
    });
    expect(r3.error).not.toBeNull();
  });

  it('RLS: otro usuario no ve ni usa la tarjeta', async () => {
    const cardRow = (await client.from('credit_cards').select('*').single()).data;
    if (!cardRow) throw new Error('sin tarjeta');
    const seen = await other.from('credit_cards').select('*');
    expect(seen.data).toEqual([]);
    const otherUser = (await other.auth.getUser()).data.user?.id ?? '';
    const otherPeriod = await other
      .from('periods')
      .insert({ user_id: otherUser, start_date: '2026-12-16', end_date: '2026-12-31' })
      .select()
      .single();
    const stolen = await other.from('transactions').insert({
      user_id: otherUser,
      period_id: otherPeriod.data?.id ?? '',
      type: 'gasto',
      amount: 100,
      date: '2026-12-20',
      card_id: cardRow.id,
      card_kind: 'compra',
    });
    expect(stolen.error).not.toBeNull();
  });
});
