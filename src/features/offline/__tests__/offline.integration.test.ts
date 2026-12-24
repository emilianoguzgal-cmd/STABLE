/**
 * Modo sin internet contra Supabase local (npm run test:integration):
 * 5 gastos sin conexión se suben una sola vez y el Saldo libre cuadra;
 * en la base gana el cambio más reciente.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { onlineManager } from '@tanstack/react-query';

import { loadPeriodSummary } from '@/features/data/loadSummary';
import type { PeriodRow, Profile } from '@/features/data/mappers';
import { buildSummaryInput } from '@/features/data/summaryInput';
import { addExpense, markPaid, updateTx } from '@/features/data/txMutations';
import { saveOnboarding } from '@/features/onboarding/save';
import { computePeriodSummary } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

import { executeOp } from '../executor';
import { flushNow, outbox, withPending } from '../runtime';

const RUN = process.env.STABL_INTEGRATION === '1';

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

d('modo sin internet (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let userId = '';
  let profile: Profile;
  let period: PeriodRow;

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const a = await client.auth.signUp({
      email: `offline-${Date.now()}@stabl.test`,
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
    profile = (await client.from('profiles').select('*').single()).data as Profile;
    period = (await client.from('periods').select('*').order('start_date').limit(1).single())
      .data as PeriodRow;
  });

  afterAll(async () => {
    onlineManager.setOnline(true);
    await outbox.clear();
    await client.rpc('delete_my_account');
  });

  async function serverRows() {
    return (await client.from('transactions').select('*').eq('period_id', period.id)).data ?? [];
  }

  it('5 gastos sin conexión: se suben una sola vez y el Saldo libre cuadra', async () => {
    const before = await loadPeriodSummary(profile, period);

    onlineManager.setOnline(false);
    const amounts = [pesos(120), pesos(45.5), pesos(300), pesos(89.9), pesos(15)];
    const ids: string[] = [];
    for (const amount of amounts) {
      const row = await addExpense({
        userId,
        periodId: period.id,
        amount,
        categoryId: null,
        templateId: null,
        note: null,
        date: period.start_date,
      });
      ids.push(row.id);
    }
    expect(outbox.size).toBe(5);
    expect((await serverRows()).filter((r) => ids.includes(r.id))).toHaveLength(0);

    // Lo que se ve sin conexión: lo guardado + lo pendiente
    const templates = (await client.from('expense_templates').select('*')).data ?? [];
    const localRows = withPending(
      'transactions',
      await serverRows(),
      (r) => r.period_id === period.id,
    );
    const local = computePeriodSummary(
      buildSummaryInput({ profile, period, transactions: localRows, templates, movements: [] }),
    );
    const spent = amounts.reduce((s, a) => s + a, 0);
    expect(local.saldoLibre).toBe(before.saldoLibre - spent);

    // La conexión regresa justo después de que el primero llegó pero sin respuesta
    const first = outbox.ops()[0];
    if (!first) throw new Error('sin cola');
    expect(await executeOp(client, first)).toBe('ok');

    onlineManager.setOnline(true);
    await flushNow();
    await flushNow();
    expect(outbox.size).toBe(0);

    const uploaded = (await serverRows()).filter((r) => ids.includes(r.id));
    expect(uploaded).toHaveLength(5);

    const after = await loadPeriodSummary(profile, period);
    expect(after.saldoLibre).toBe(local.saldoLibre);
    expect(after.saldoLibre).toBe(before.saldoLibre - spent);
  });

  it('editar y marcar pagado sin conexión se sube al volver', async () => {
    const pending = (
      await client
        .from('transactions')
        .insert({
          user_id: userId,
          period_id: period.id,
          type: 'gasto',
          amount: pesos(500),
          status: 'pendiente',
          date: period.end_date,
        })
        .select()
        .single()
    ).data;
    if (!pending) throw new Error('sin pendiente');

    onlineManager.setOnline(false);
    await markPaid(pending as never);
    await updateTx(pending.id, { note: 'Pagado en efectivo' });
    expect(outbox.size).toBe(2);
    onlineManager.setOnline(true);
    await flushNow();

    const row = (await client.from('transactions').select('*').eq('id', pending.id).single()).data;
    expect(row).toMatchObject({ status: 'pagado', note: 'Pagado en efectivo' });
  });

  it('gana el cambio más reciente aunque el viejo llegue después', async () => {
    const tx = (
      await client
        .from('transactions')
        .insert({
          user_id: userId,
          period_id: period.id,
          type: 'gasto',
          amount: pesos(100),
          status: 'pagado',
          date: period.start_date,
        })
        .select()
        .single()
    ).data;
    if (!tx) throw new Error('sin movimiento');

    // Celular A (sin internet) cambia el monto; un poco después el celular B también,
    // y B sube primero. Cuando A sube su cambio (más viejo), no debe pisar el de B.
    const t0 = new Date(tx.updated_at).getTime();
    await new Promise((r) => setTimeout(r, 100));
    const at = (ms: number) => new Date(t0 + ms).toISOString();
    const b = await executeOp(client, {
      id: 'b',
      at: at(40),
      kind: 'update',
      table: 'transactions',
      rowId: tx.id,
      patch: { amount: pesos(222) },
    });
    const a = await executeOp(client, {
      id: 'a',
      at: at(20),
      kind: 'update',
      table: 'transactions',
      rowId: tx.id,
      patch: { amount: pesos(111) },
    });
    expect([a, b]).toEqual(['ok', 'ok']);
    const row = (await client.from('transactions').select('amount').eq('id', tx.id).single()).data;
    expect(row?.amount).toBe(pesos(222));

    // Un cambio aún más nuevo sí se aplica
    await executeOp(client, {
      id: 'c',
      at: new Date().toISOString(),
      kind: 'update',
      table: 'transactions',
      rowId: tx.id,
      patch: { amount: pesos(333) },
    });
    const row2 = (await client.from('transactions').select('amount').eq('id', tx.id).single()).data;
    expect(row2?.amount).toBe(pesos(333));
  });
});
