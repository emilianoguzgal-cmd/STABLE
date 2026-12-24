import { classify } from '../executor';
import { Outbox, compactOps, type ExecResult, type KeyValueStorage, type Op } from '../outbox';
import { applyOps, applyOpsToOne, pendingCount } from '../overlay';

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
  };
}

type Tx = { id: string; amount: number; status: string; period_id: string; updated_at?: string };

const expense = (id: string, amount: number): Tx => ({
  id,
  amount,
  status: 'pagado',
  period_id: 'p1',
});

/** Base de datos de mentira: una tabla de movimientos que ignora ids repetidos. */
function fakeServer() {
  const rows = new Map<string, Tx>();
  let online = false;
  const exec = async (op: Op): Promise<ExecResult> => {
    if (!online) return 'network';
    if (op.kind === 'insert') {
      if (!rows.has(op.row.id)) rows.set(op.row.id, op.row as unknown as Tx);
    } else if (op.kind === 'update') {
      const r = rows.get(op.rowId);
      if (r) rows.set(op.rowId, { ...r, ...op.patch } as Tx);
    } else if (op.kind === 'delete') {
      rows.delete(op.rowId);
    }
    return 'ok';
  };
  return {
    rows,
    exec,
    setOnline: (v: boolean) => {
      online = v;
    },
  };
}

describe('cola sin internet', () => {
  it('5 gastos sin conexión se suben una sola vez al volver el internet', async () => {
    const storage = memoryStorage();
    const box = new Outbox(storage);
    const server = fakeServer();
    for (let i = 1; i <= 5; i++) {
      await box.enqueue({ kind: 'insert', table: 'transactions', row: expense(`t${i}`, 100 * i) });
    }
    expect(box.size).toBe(5);

    // Sin internet: no sube nada y no pierde nada
    expect(await box.flush(server.exec)).toEqual({ sent: 0, rejected: [], remaining: 5 });
    expect(server.rows.size).toBe(0);

    server.setOnline(true);
    expect(await box.flush(server.exec)).toEqual({ sent: 5, rejected: [], remaining: 0 });
    expect(await box.flush(server.exec)).toEqual({ sent: 0, rejected: [], remaining: 0 });
    expect(server.rows.size).toBe(5);
    const total = [...server.rows.values()].reduce((s, r) => s + r.amount, 0);
    expect(total).toBe(1500);
  });

  it('se guarda en el celular: sobrevive a cerrar la app', async () => {
    const storage = memoryStorage();
    const a = new Outbox(storage);
    await a.enqueue({ kind: 'insert', table: 'transactions', row: expense('t1', 500) });
    const b = new Outbox(storage);
    await b.load();
    expect(b.ops()).toHaveLength(1);
    expect(b.ops()[0]).toMatchObject({ kind: 'insert', row: { id: 't1' } });
  });

  it('si se corta a la mitad, sigue donde se quedó sin repetir', async () => {
    const box = new Outbox(memoryStorage());
    const server = fakeServer();
    server.setOnline(true);
    for (let i = 1; i <= 3; i++) {
      await box.enqueue({ kind: 'insert', table: 'transactions', row: expense(`t${i}`, 100) });
    }
    let calls = 0;
    const flaky = async (op: Op) => {
      calls++;
      if (calls === 2) return 'network' as const;
      return server.exec(op);
    };
    expect(await box.flush(flaky)).toMatchObject({ sent: 1, remaining: 2 });
    expect(await box.flush(server.exec)).toMatchObject({ sent: 2, remaining: 0 });
    expect(server.rows.size).toBe(3);
  });

  it('reintentar un registro que ya llegó no lo duplica (id del celular)', async () => {
    const server = fakeServer();
    server.setOnline(true);
    const op: Op = {
      id: 'x',
      at: '2026-12-24T10:00:00.000Z',
      kind: 'insert',
      table: 'transactions',
      row: expense('t1', 900),
    };
    await server.exec(op);
    await server.exec(op);
    expect(server.rows.size).toBe(1);
  });

  it('lo que la base rechaza se quita y se avisa; lo demás sigue', async () => {
    const box = new Outbox(memoryStorage());
    await box.enqueue({ kind: 'insert', table: 'transactions', row: expense('malo', -1) });
    await box.enqueue({ kind: 'insert', table: 'transactions', row: expense('bueno', 100) });
    const res = await box.flush(async (op) =>
      op.kind === 'insert' && op.row.id === 'malo' ? 'rejected' : 'ok',
    );
    expect(res.sent).toBe(1);
    expect(res.rejected).toHaveLength(1);
    expect(res.remaining).toBe(0);
  });

  it('dos subidas a la vez comparten la misma (no se manda doble)', async () => {
    const box = new Outbox(memoryStorage());
    const server = fakeServer();
    server.setOnline(true);
    await box.enqueue({ kind: 'insert', table: 'transactions', row: expense('t1', 100) });
    let calls = 0;
    const exec = async (op: Op) => {
      calls++;
      return server.exec(op);
    };
    const [a, b] = await Promise.all([box.flush(exec), box.flush(exec)]);
    expect(a).toBe(b);
    expect(calls).toBe(1);
  });

  it('un cambio hecho mientras se sube el registro no se pierde', async () => {
    const box = new Outbox(memoryStorage());
    const server = fakeServer();
    server.setOnline(true);
    await box.enqueue({ kind: 'insert', table: 'transactions', row: expense('t1', 100) });
    const exec = async (op: Op) => {
      if (op.kind === 'insert') {
        await box.enqueue({
          kind: 'update',
          table: 'transactions',
          rowId: 't1',
          patch: { amount: 250 },
        });
      }
      return server.exec(op);
    };
    await box.flush(exec);
    await box.flush(server.exec);
    expect(server.rows.get('t1')?.amount).toBe(250);
  });
});

describe('juntar cambios', () => {
  const at = '2026-12-24T10:00:00.000Z';
  it('registrar y luego editar sin internet = un solo registro con el cambio', () => {
    const ops = compactOps([
      { id: '1', at, kind: 'insert', table: 'transactions', row: expense('t1', 100) },
      { id: '2', at, kind: 'update', table: 'transactions', rowId: 't1', patch: { amount: 300 } },
    ]);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ kind: 'insert', row: { amount: 300, updated_at: at } });
  });

  it('registrar y borrar sin internet = nada que subir', () => {
    const ops = compactOps([
      { id: '1', at, kind: 'insert', table: 'transactions', row: expense('t1', 100) },
      { id: '2', at, kind: 'delete', table: 'transactions', rowId: 't1' },
    ]);
    expect(ops).toEqual([]);
  });

  it('un cambio condicionado que no aplica no altera el registro', () => {
    const ops = compactOps([
      { id: '1', at, kind: 'insert', table: 'transactions', row: expense('t1', 100) },
      {
        id: '2',
        at,
        kind: 'update',
        table: 'transactions',
        rowId: 't1',
        patch: { status: 'pagado', amount: 1 },
        match: { status: 'pendiente' },
      },
    ]);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ row: { amount: 100 } });
  });
});

describe('mostrar lo pendiente sobre lo guardado', () => {
  const at = '2026-12-24T10:00:00.000Z';
  const saved: Tx[] = [expense('a', 100), { ...expense('b', 200), status: 'pendiente' }];
  const ops: Op[] = [
    { id: '1', at, kind: 'insert', table: 'transactions', row: expense('n1', 50) },
    {
      id: '2',
      at,
      kind: 'update',
      table: 'transactions',
      rowId: 'b',
      patch: { status: 'pagado' },
      match: { status: 'pendiente' },
    },
    { id: '3', at, kind: 'delete', table: 'transactions', rowId: 'a' },
    { id: '4', at, kind: 'insert', table: 'goal_movements', row: { id: 'g1' } },
  ];

  it('aplica alta, cambio y borrado; ignora otras tablas', () => {
    const out = applyOps(saved, ops, 'transactions');
    expect(out.map((r) => r.id)).toEqual(['n1', 'b']);
    expect(out.find((r) => r.id === 'b')).toMatchObject({ status: 'pagado', updated_at: at });
  });

  it('un alta que ya llegó a la base no se muestra doble', () => {
    const out = applyOps([...saved, expense('n1', 50)], ops, 'transactions');
    expect(out.filter((r) => r.id === 'n1')).toHaveLength(1);
  });

  it('solo agrega altas que pertenecen a la lista (mismo periodo)', () => {
    const out = applyOps(saved, ops, 'transactions', (r) => r.period_id === 'otro');
    expect(out.some((r) => r.id === 'n1')).toBe(false);
  });

  it('detalle de un registro', () => {
    expect(applyOpsToOne(null, ops, 'transactions', 'n1')).toMatchObject({ amount: 50 });
    expect(applyOpsToOne(expense('a', 1), ops, 'transactions', 'a')).toBeNull();
  });

  it('cuenta los cambios pendientes (sin tareas internas)', () => {
    expect(pendingCount([...ops, { id: '5', at, kind: 'task', name: 'reestimar', args: {} }])).toBe(
      4,
    );
  });
});

describe('errores al subir', () => {
  it('sin red, sesión vencida o servidor caído se reintenta', () => {
    expect(classify({ error: { message: 'TypeError: Network request failed' }, status: 0 })).toBe(
      'network',
    );
    expect(classify({ error: { message: 'JWT expired' }, status: 401 })).toBe('network');
    expect(classify({ error: { message: 'x' }, status: 503 })).toBe('network');
  });
  it('permisos o datos inválidos son rechazo', () => {
    expect(classify({ error: { message: 'violates check', code: '23514' }, status: 400 })).toBe(
      'rejected',
    );
    expect(classify({ error: { message: 'rls', code: '42501' }, status: 403 })).toBe('rejected');
    expect(classify({ error: null, status: 201 })).toBe('ok');
  });
});
