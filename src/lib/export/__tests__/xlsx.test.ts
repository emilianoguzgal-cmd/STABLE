import { buildXlsx, crc32, excelDate, readZipEntries } from '../xlsx';

const text = (b: Uint8Array) => new TextDecoder().decode(b);

describe('zip', () => {
  it('CRC32 estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe('Excel (.xlsx)', () => {
  const book = buildXlsx([
    {
      name: 'Movimientos',
      columns: [
        { header: 'Fecha', kind: 'date', width: 12 },
        { header: 'Concepto', kind: 'text', width: 30 },
        { header: 'Monto', kind: 'money', width: 14 },
      ],
      rows: [
        ['2026-12-20', 'Súper & <otros> "fin"', 123456],
        ['2026-12-21', null, -5000],
      ],
    },
  ]);
  const entries = readZipEntries(book);

  it('es un zip con las partes de un libro de Excel', () => {
    expect(book[0]).toBe(0x50);
    expect(book[1]).toBe(0x4b);
    expect(Object.keys(entries).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/app.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);
  });

  it('cada parte pasa su CRC', () => {
    for (const e of Object.values(entries)) expect(crc32(e.data)).toBe(e.crc);
  });

  it('montos como número en pesos con formato, fechas como fecha de Excel, texto escapado', () => {
    const sheet = text(entries['xl/worksheets/sheet1.xml']!.data);
    expect(sheet).toContain('<c r="A2" s="1"><v>46376</v></c>');
    expect(sheet).toContain('Súper &amp; &lt;otros&gt; &quot;fin&quot;');
    expect(sheet).toContain('<c r="C2" s="2"><v>1234.56</v></c>');
    expect(sheet).toContain('<c r="C3" s="2"><v>-50</v></c>');
    expect(sheet).not.toContain('r="B3"'); // celda vacía
    expect(sheet).toContain('<col min="2" max="2" width="30" customWidth="1"/>');
    expect(text(entries['xl/workbook.xml']!.data)).toContain('name="Movimientos"');
  });

  it('fecha de Excel (días desde 1899-12-30)', () => {
    expect(excelDate('1900-03-01')).toBe(61);
    expect(excelDate('2026-12-20')).toBe(46376);
  });

  it('nombre de hoja inválido se limpia', () => {
    const b = buildXlsx([{ name: 'Dic/2026: [todo]*?', columns: [], rows: [] }]);
    expect(text(readZipEntries(b)['xl/workbook.xml']!.data)).toContain('name="Dic 2026 todo"');
  });
});
