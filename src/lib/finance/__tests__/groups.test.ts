import { pesos } from '../../money';
import { buildUpcoming } from '../groups';
import type { FinanceTemplate, FinanceTransaction } from '../types';

const tpl = (id: string, groupId: string | null): FinanceTemplate => ({
  id,
  kind: 'fijo',
  name: id,
  amount: 0,
  groupId,
});
const pend = (id: string, templateId: string | null, date: string, amount: number) =>
  ({
    id,
    type: 'gasto',
    amount,
    status: 'pendiente',
    date,
    templateId,
  }) as FinanceTransaction;

describe('grupos en Próximos pagos', () => {
  const templates = [
    tpl('luz', 'g1'),
    tpl('agua', 'g1'),
    tpl('internet', 'g1'),
    tpl('renta', null),
  ];
  const groups = [{ id: 'g1', name: 'Servicios hogar' }];

  it('junta los pendientes del grupo en una fila con suma y cuántos faltan', () => {
    const rows = buildUpcoming(
      [
        pend('1', 'luz', '2026-11-20', pesos(650)),
        pend('2', 'agua', '2026-11-25', pesos(280)),
        pend('3', 'renta', '2026-11-22', pesos(7000)),
      ],
      templates,
      groups,
    );
    expect(rows).toHaveLength(2);
    const g = rows[0];
    expect(g?.kind).toBe('group');
    if (g?.kind !== 'group') throw new Error('se esperaba grupo');
    expect(g.name).toBe('Servicios hogar');
    expect(g.total).toBe(pesos(930));
    expect(g.pendingCount).toBe(2);
    expect(g.date).toBe('2026-11-20');
    expect(g.items.map((i) => i.id)).toEqual(['1', '2']);
    expect(rows[1]?.kind).toBe('single');
  });

  it('ordena por fecha (el grupo usa su fecha más próxima)', () => {
    const rows = buildUpcoming(
      [pend('1', 'luz', '2026-11-26', 100), pend('3', 'renta', '2026-11-22', 100)],
      templates,
      groups,
    );
    expect(rows.map((r) => r.kind)).toEqual(['single', 'group']);
  });

  it('si el grupo no tiene pendientes, no aparece', () => {
    const rows = buildUpcoming([pend('3', 'renta', '2026-11-22', 100)], templates, groups);
    expect(rows).toHaveLength(1);
  });

  it('gastos sin plantilla (ej. recargos) van sueltos', () => {
    const rows = buildUpcoming([pend('9', null, '2026-11-22', 100)], templates, groups);
    expect(rows[0]?.kind).toBe('single');
  });

  it('si el grupo fue deshecho (no existe), sus gastos van sueltos', () => {
    const rows = buildUpcoming([pend('1', 'luz', '2026-11-20', 100)], templates, []);
    expect(rows[0]?.kind).toBe('single');
  });
});
