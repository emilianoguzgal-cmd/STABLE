import { toCsv } from '../csv';

describe('CSV', () => {
  it('arma encabezado y filas con signo y pesos', () => {
    const csv = toCsv([
      {
        date: '2026-11-20',
        type: 'gasto',
        status: 'pagado',
        category: 'Súper',
        concept: 'Súper',
        amount: 123450,
        note: null,
      },
      {
        date: '2026-11-16',
        type: 'ingreso',
        status: 'pagado',
        category: '',
        concept: 'Ingreso',
        amount: 1000000,
        note: 'Quincena',
      },
      {
        date: '2026-11-18',
        type: 'ajuste',
        status: 'pagado',
        category: '',
        concept: 'Ajuste',
        amount: -5000,
        note: 'Efectivo, sin anotar',
      },
    ]);
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe('Fecha,Tipo,Estado,Categoría,Concepto,Monto (MXN),Nota');
    expect(lines[1]).toBe('2026-11-20,Gasto,Pagado,Súper,Súper,-1234.50,');
    expect(lines[2]).toBe('2026-11-16,Ingreso,Pagado,,Ingreso,10000,Quincena');
    expect(lines[3]).toBe('2026-11-18,Ajuste,Pagado,,Ajuste,-50,"Efectivo, sin anotar"');
  });

  it('escapa comillas y neutraliza fórmulas', () => {
    const csv = toCsv([
      {
        date: '2026-11-20',
        type: 'gasto',
        status: 'pendiente',
        category: 'Otros',
        concept: '=HYPERLINK("x")',
        amount: 100,
        note: 'dijo "hola"',
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"dijo ""hola"""');
  });
});
