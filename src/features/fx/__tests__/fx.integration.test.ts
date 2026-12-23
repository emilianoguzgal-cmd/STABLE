/**
 * Integración Pro: multimoneda (Supabase local, npm run test:integration).
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { addExpense } from '@/features/data/txMutations';
import { saveOnboarding } from '@/features/onboarding/save';
import { toMxn } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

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

d('Pro: multimoneda (Supabase local)', () => {
  let client: SupabaseClient<Database>;
  let userId = '';
  let periodId = '';

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    client = require('@/lib/supabase/client').supabase;
    const a = await client.auth.signUp({
      email: `fx-${Date.now()}@stabl.test`,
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

  it('guarda el monto original, la moneda y el tipo de cambio; amount en pesos', async () => {
    const rateMicro = 17_234_500;
    const tx = await addExpense({
      userId,
      periodId,
      amount: toMxn(5000, rateMicro),
      categoryId: null,
      templateId: null,
      note: 'Hotel',
      fx: { currency: 'USD', originalAmount: 5000, rateMicro },
    });
    expect(tx.amount).toBe(86173);
    expect(tx.original_amount).toBe(5000);
    expect(tx.currency).toBe('USD');
    expect(tx.fx_rate_micro).toBe(rateMicro);
  });

  it('la base rechaza moneda sin tipo de cambio o moneda no soportada', async () => {
    const base = {
      user_id: userId,
      period_id: periodId,
      type: 'gasto' as const,
      amount: 1000,
      status: 'pagado' as const,
      date: '2026-12-20',
    };
    const a = await client
      .from('transactions')
      .insert({ ...base, currency: 'USD', original_amount: 100 });
    expect(a.error).not.toBeNull();
    const b = await client
      .from('transactions')
      .insert({ ...base, currency: 'JPY', original_amount: 100, fx_rate_micro: 100000 });
    expect(b.error).not.toBeNull();
  });

  it('tipos de cambio: la app los lee pero no los puede escribir', async () => {
    const w = await client
      .from('exchange_rates')
      .insert({ currency: 'USD', date: '2026-12-22', rate_micro: 17_000_000 });
    expect(w.error).not.toBeNull();
    const r = await client.from('exchange_rates').select('*');
    expect(r.error).toBeNull();
  });
});
