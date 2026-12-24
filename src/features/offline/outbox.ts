/**
 * Cola de cambios hechos sin internet ("outbox"). Sin React Native: se prueba en Node.
 *
 * - Cada cambio se guarda en el celular (almacenamiento inyectado) y se sube en orden.
 * - Los registros nuevos llevan un id generado en el celular: reintentar un insert nunca duplica
 *   (en la base se usa `on conflict (id) do nothing`).
 * - Los cambios llevan la hora en que se hicieron (`at`): en la base gana el más reciente
 *   (ver la migración de "último cambio gana").
 */

export type OfflineTable =
  | 'transactions'
  | 'goal_movements'
  | 'loans'
  | 'loan_payments'
  | 'shared_expenses'
  | 'shared_settlements';

/** Tablas con `updated_at`: en ellas gana el cambio más reciente. */
export const LWW_TABLES: ReadonlySet<OfflineTable> = new Set<OfflineTable>([
  'transactions',
  'loans',
  'shared_expenses',
]);

export type Row = Record<string, unknown> & { id: string };

export type Op =
  | { id: string; at: string; kind: 'insert'; table: OfflineTable; row: Row }
  | {
      id: string;
      at: string;
      kind: 'update';
      table: OfflineTable;
      rowId: string;
      patch: Record<string, unknown>;
      /** Solo se aplica si la fila cumple estas igualdades (p. ej. status = 'pendiente') */
      match?: Record<string, unknown>;
    }
  | { id: string; at: string; kind: 'delete'; table: OfflineTable; rowId: string }
  /** Lógica que necesita la base (p. ej. volver a estimar recibos); corre al subir. */
  | { id: string; at: string; kind: 'task'; name: string; args: Record<string, unknown> };

export type NewOp = Op extends infer O ? (O extends Op ? Omit<O, 'id' | 'at'> : never) : never;

/** ok = se aplicó (o ya estaba); network = reintentar después; rejected = la base no lo acepta */
export type ExecResult = 'ok' | 'network' | 'rejected';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
}

export interface FlushResult {
  sent: number;
  rejected: Op[];
  remaining: number;
}

/**
 * Junta cambios redundantes antes de subir:
 * - insert + update de la misma fila → un insert con el cambio ya aplicado
 * - insert + delete → nada (nunca llegó a la base)
 */
export function compactOps(ops: Op[], inFlightId: string | null = null): Op[] {
  const out: Op[] = [];
  for (const op of ops) {
    if (op.kind === 'update' || op.kind === 'delete') {
      const idx = out.findIndex(
        (o) =>
          o.kind === 'insert' &&
          o.id !== inFlightId && // el que se está subiendo ya no se puede cambiar
          o.table === op.table &&
          o.row.id === op.rowId,
      );
      const ins = idx >= 0 ? out[idx] : undefined;
      if (ins && ins.kind === 'insert') {
        if (op.kind === 'delete') {
          // Quita el insert y cualquier cambio posterior de esa fila
          out.splice(idx, 1);
          for (let i = out.length - 1; i >= 0; i--) {
            const o = out[i];
            if (o && (o.kind === 'update' || o.kind === 'delete') && o.rowId === op.rowId) {
              out.splice(i, 1);
            }
          }
          continue;
        }
        if (matches(ins.row, op.match)) {
          out[idx] = {
            ...ins,
            row: {
              ...ins.row,
              ...op.patch,
              ...(LWW_TABLES.has(op.table) ? { updated_at: op.at } : {}),
            },
          };
        }
        continue;
      }
    }
    out.push(op);
  }
  return out;
}

export function matches(row: Record<string, unknown>, match?: Record<string, unknown>): boolean {
  if (!match) return true;
  return Object.entries(match).every(([k, v]) => row[k] === v);
}

type Listener = (ops: readonly Op[]) => void;

export class Outbox {
  private items: Op[] = [];
  private loaded = false;
  private listeners = new Set<Listener>();
  private flushing: Promise<FlushResult> | null = null;
  private inFlightId: string | null = null;
  private seq = 0;

  constructor(
    private storage: KeyValueStorage,
    private key = 'stabl.outbox.v1',
    private now: () => Date = () => new Date(),
  ) {}

  private loading: Promise<void> | null = null;

  /** Lee la cola guardada (una sola vez, aunque se llame muchas veces a la vez). */
  load(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.loading ??= this.doLoad();
    return this.loading;
  }

  private async doLoad(): Promise<void> {
    try {
      const raw = await this.storage.getItem(this.key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      this.items = Array.isArray(parsed) ? (parsed as Op[]) : [];
    } catch {
      // Si el almacenamiento está dañado, empezamos vacíos (no hay nada que podamos rescatar)
    }
    this.loaded = true;
    this.emit();
  }

  ops(): readonly Op[] {
    return this.items;
  }

  get size(): number {
    return this.items.length;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  async enqueue(ops: NewOp | NewOp[]): Promise<Op[]> {
    await this.load();
    const list = Array.isArray(ops) ? ops : [ops];
    const at = this.now().toISOString();
    const created = list.map(
      (o) => ({ ...o, id: `${Date.now().toString(36)}-${(this.seq++).toString(36)}`, at }) as Op,
    );
    this.items = compactOps([...this.items, ...created], this.inFlightId);
    await this.persist();
    return created;
  }

  async clear(): Promise<void> {
    this.loaded = true;
    this.items = [];
    await this.persist();
  }

  /**
   * Sube los cambios en orden. Se detiene en el primero que falle por red (se reintenta después).
   * Los que la base rechaza se quitan y se regresan en `rejected`.
   * Llamarlo varias veces a la vez comparte la misma subida.
   */
  flush(exec: (op: Op) => Promise<ExecResult>): Promise<FlushResult> {
    if (this.flushing) return this.flushing;
    this.flushing = this.doFlush(exec).finally(() => {
      this.flushing = null;
    });
    return this.flushing;
  }

  get isFlushing(): boolean {
    return this.flushing !== null;
  }

  private async doFlush(exec: (op: Op) => Promise<ExecResult>): Promise<FlushResult> {
    await this.load();
    let sent = 0;
    const rejected: Op[] = [];
    while (this.items.length > 0) {
      const op = this.items[0] as Op;
      let res: ExecResult;
      this.inFlightId = op.id;
      try {
        res = await exec(op);
      } catch {
        res = 'network';
      } finally {
        this.inFlightId = null;
      }
      if (res === 'network') break;
      // Quitar por id: mientras subíamos pudieron encolarse más cambios
      this.items = this.items.filter((o) => o.id !== op.id);
      if (res === 'ok') sent++;
      else rejected.push(op);
      await this.persist();
    }
    return { sent, rejected, remaining: this.items.length };
  }

  private async persist(): Promise<void> {
    this.emit();
    try {
      await this.storage.setItem(this.key, JSON.stringify(this.items));
    } catch {
      // Sin espacio: los cambios siguen en memoria y se suben si hay internet
    }
  }

  private emit() {
    for (const fn of this.listeners) fn(this.items);
  }
}
