/**
 * Finanzas compartidas contra Supabase local (npm run test:integration):
 * RLS (solo miembros), entrar con código, gasto sin internet, liquidar y Saldo libre.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { onlineManager } from '@tanstack/react-query';
import { readFileSync } from 'fs';
import { join } from 'path';

import { loadPeriodSummary } from '@/features/data/loadSummary';
import type { PeriodRow, Profile } from '@/features/data/mappers';
import { flushNow, outbox } from '@/features/offline/runtime';
import { saveOnboarding } from '@/features/onboarding/save';
import { groupBalances, myPosition, splitEqual } from '@/lib/finance';
import { pesos } from '@/lib/money';
import type { Database } from '@/lib/supabase/database.types';

import {
  addSettlement,
  addSharedExpense,
  createGroup,
  toSharedExpense,
  toSharedSettlement,
} from '../data';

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

const newClient = () =>
  createClient<Database>('http://127.0.0.1:54321', localKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

d('finanzas compartidas (Supabase local)', () => {
  let a: SupabaseClient<Database>;
  const b = newClient();
  const c = newClient();
  let aId = '';
  let bId = '';
  let profile: Profile;
  let period: PeriodRow;
  let groupId = '';
  let code = '';

  beforeAll(async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    a = require('@/lib/supabase/client').supabase;
    const stamp = Date.now();
    const ra = await a.auth.signUp({ email: `ana-${stamp}@stabl.test`, password: 'prueba12345' });
    const rb = await b.auth.signUp({ email: `beto-${stamp}@stabl.test`, password: 'prueba12345' });
    const rc = await c.auth.signUp({ email: `caro-${stamp}@stabl.test`, password: 'prueba12345' });
    if (ra.error || rb.error || rc.error) throw ra.error ?? rb.error ?? rc.error;
    aId = ra.data.user?.id ?? '';
    bId = rb.data.user?.id ?? '';
    await saveOnboarding(aId, {
      incomeType: 'fijo',
      incomeAmount: pesos(6000),
      period: { type: 'quincenal', startDay1: 1, startDay2: 16 },
      expenses: [],
      goal: null,
    });
    profile = (await a.from('profiles').select('*').single()).data as Profile;
    period = (await a.from('periods').select('*').order('start_date').limit(1).single())
      .data as PeriodRow;
  });

  afterAll(async () => {
    onlineManager.setOnline(true);
    await outbox.clear();
    await a.rpc('delete_my_account');
    await b.rpc('delete_my_account');
    await c.rpc('delete_my_account');
  });

  it('crear grupo y entrar con código', async () => {
    const g = await createGroup('Casa', 'Ana');
    groupId = g.id;
    code = g.invite_code;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const joined = await b.rpc('join_shared_group', {
      p_code: code.toLowerCase(),
      p_display_name: 'Beto',
    });
    expect(joined.error).toBeNull();
    expect(joined.data).toBe(groupId);
    const members = (await b.from('shared_members').select('display_name')).data ?? [];
    expect(members.map((m) => m.display_name).sort()).toEqual(['Ana', 'Beto']);
    const bad = await c.rpc('join_shared_group', { p_code: 'ZZZZZZZZ', p_display_name: 'Caro' });
    expect(bad.error?.message).toMatch(/Código no válido/);
  });

  it('gasto sin internet: se sube una vez y Beto lo ve; "Beto te debe $450"', async () => {
    onlineManager.setOnline(false);
    await addSharedExpense({
      userId: aId,
      groupId,
      paidBy: aId,
      amount: pesos(900),
      description: 'Súper',
      categorySlug: 'super',
      date: period.start_date,
      splitType: 'igual',
      shares: splitEqual(pesos(900), [aId, bId]),
    });
    expect(outbox.size).toBe(1);
    onlineManager.setOnline(true);
    await flushNow();
    expect(outbox.size).toBe(0);

    const seen = ((await b.from('shared_expenses').select('*')).data ?? []).map(toSharedExpense);
    expect(seen).toHaveLength(1);
    expect(myPosition(groupBalances(seen, []), aId)).toEqual({ teDeben: pesos(450), debes: 0 });
    expect(myPosition(groupBalances(seen, []), bId)).toEqual({ teDeben: 0, debes: pesos(450) });

    // En la cuenta de Ana salen los $900 (6,000 → 5,100)
    expect((await loadPeriodSummary(profile, period)).tengo).toBe(pesos(5100));
  });

  it('liquidar: Beto le paga a Ana y el saldo queda en cero', async () => {
    const r = await b.from('shared_settlements').insert({
      group_id: groupId,
      from_user: bId,
      to_user: aId,
      amount: pesos(450),
      date: period.start_date,
      created_by: bId,
    });
    expect(r.error).toBeNull();
    const ex = ((await a.from('shared_expenses').select('*')).data ?? []).map(toSharedExpense);
    const st = ((await a.from('shared_settlements').select('*')).data ?? []).map(
      toSharedSettlement,
    );
    expect(myPosition(groupBalances(ex, st), aId)).toEqual({ teDeben: 0, debes: 0 });
    // A Ana le regresan $450
    expect((await loadPeriodSummary(profile, period)).tengo).toBe(pesos(5550));
  });

  it('la base revisa las partes y quién pagó', async () => {
    const sum = await a.from('shared_expenses').insert({
      group_id: groupId,
      paid_by: aId,
      amount: 1000,
      description: 'X',
      date: period.start_date,
      split_type: 'monto',
      shares: [
        { user_id: aId, amount: 600 },
        { user_id: bId, amount: 300 },
      ],
      created_by: aId,
    });
    expect(sum.error?.message).toMatch(/no suman/);
    const outsider = (await c.auth.getUser()).data.user?.id ?? '';
    const payer = await a.from('shared_expenses').insert({
      group_id: groupId,
      paid_by: outsider,
      amount: 1000,
      description: 'X',
      date: period.start_date,
      split_type: 'igual',
      shares: [{ user_id: aId, amount: 1000 }],
      created_by: aId,
    });
    expect(payer.error?.message).toMatch(/no es del grupo/);
    await expect(
      addSettlement({
        userId: aId,
        groupId,
        fromUser: aId,
        toUser: outsider,
        amount: 100,
        date: period.start_date,
      }),
    ).resolves.toBeUndefined();
    // La liquidación con alguien de fuera se rechaza al subir (no queda en la base)
    expect(outbox.size).toBe(0);
    expect((await a.from('shared_settlements').select('id')).data).toHaveLength(1);
  });

  it('RLS: quien no es miembro no ve ni toca nada del grupo', async () => {
    expect((await c.from('shared_groups').select('*')).data).toEqual([]);
    expect((await c.from('shared_members').select('*')).data).toEqual([]);
    expect((await c.from('shared_expenses').select('*')).data).toEqual([]);
    expect((await c.from('shared_settlements').select('*')).data).toEqual([]);
    const cId = (await c.auth.getUser()).data.user?.id ?? '';
    const ins = await c.from('shared_expenses').insert({
      group_id: groupId,
      paid_by: cId,
      amount: 100,
      description: 'X',
      date: period.start_date,
      split_type: 'igual',
      shares: [{ user_id: cId, amount: 100 }],
      created_by: cId,
    });
    expect(ins.error).not.toBeNull();
    // No puede meterse como miembro directo
    const member = await c
      .from('shared_members')
      .insert({ group_id: groupId, user_id: cId, display_name: 'Caro' });
    expect(member.error).not.toBeNull();
    // Ni borrar gastos, ni archivar el grupo
    await c.from('shared_expenses').delete().eq('group_id', groupId);
    await c.from('shared_groups').update({ is_archived: true }).eq('id', groupId);
    expect((await a.from('shared_expenses').select('id')).data).toHaveLength(1);
    expect((await a.from('shared_groups').select('is_archived').single()).data?.is_archived).toBe(
      false,
    );
    // Y tampoco crear grupos a mano (solo con create_shared_group)
    const direct = await c
      .from('shared_groups')
      .insert({ name: 'X', invite_code: 'ABCDEFGH', created_by: cId });
    expect(direct.error).not.toBeNull();
  });

  it('Beto sale del grupo y deja de verlo', async () => {
    await b.from('shared_members').delete().eq('group_id', groupId).eq('user_id', bId);
    expect((await b.from('shared_groups').select('*')).data).toEqual([]);
    expect((await b.from('shared_expenses').select('*')).data).toEqual([]);
  });
});
