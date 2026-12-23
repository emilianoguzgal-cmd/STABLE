import { pesos } from '../../money';
import {
  CURRENCIES,
  formatForeign,
  formatRate,
  parseBanxicoDate,
  parseBanxicoSeries,
  parseRate,
  rateInput,
  toMxn,
} from '../fx';

describe('tipo de cambio', () => {
  it('se guarda como entero en millonésimas (sin decimales flotantes)', () => {
    expect(parseRate('17.2345')).toBe(17_234_500);
    expect(parseRate('17,25')).toBe(17_250_000);
    expect(parseRate(' 20 ')).toBe(20_000_000);
    expect(parseRate('18.1234567')).toBe(18_123_457); // redondea a 6 decimales
    expect(parseRate('0')).toBeNull();
    expect(parseRate('-3')).toBeNull();
    expect(parseRate('abc')).toBeNull();
    expect(parseRate('')).toBeNull();
    expect(parseRate('1000')).toBeNull(); // fuera de rango razonable
  });

  it('se muestra con 4 decimales y se edita sin ceros de más', () => {
    expect(formatRate(17_234_500)).toBe('17.2345');
    expect(formatRate(20_000_000)).toBe('20.0000');
    expect(rateInput(17_234_500)).toBe('17.2345');
    expect(rateInput(20_000_000)).toBe('20');
    expect(rateInput(17_250_000)).toBe('17.25');
  });
});

describe('conversión a pesos', () => {
  it('monto original × tipo de cambio, redondeado al centavo', () => {
    // 50.00 USD × 17.2345 = 861.725 → 861.73
    expect(toMxn(5000, 17_234_500)).toBe(86173);
    expect(toMxn(pesos(100), 20_000_000)).toBe(pesos(2000));
    expect(toMxn(1, 17_234_500)).toBe(17);
  });

  it('montos grandes sin perder precisión', () => {
    expect(toMxn(999_999_999_99, 21_123_456)).toBe(2_112_345_599_979);
  });

  it('negativos (ajustes) se redondean simétrico', () => {
    expect(toMxn(-5000, 17_234_500)).toBe(-86173);
  });

  it('monto en moneda extranjera', () => {
    expect(formatForeign(5000, 'USD')).toBe('US$50.00');
    expect(formatForeign(123456, 'EUR')).toBe('€1,234.56');
    expect(CURRENCIES).toEqual(['USD', 'EUR']);
  });
});

describe('Banxico SIE', () => {
  it('fecha dd/mm/aaaa → ISO', () => {
    expect(parseBanxicoDate('22/12/2026')).toBe('2026-12-22');
    expect(parseBanxicoDate('2026-12-22')).toBeNull();
  });

  it('lee la respuesta de la API (FIX dólar y euro), ignora N/E', () => {
    const body = {
      bmx: {
        series: [
          {
            idSerie: 'SF43718',
            titulo: 'Tipo de cambio Pesos por dólar E.U.A. FIX',
            datos: [{ fecha: '22/12/2026', dato: '17.2345' }],
          },
          {
            idSerie: 'SF46410',
            titulo: 'Euro',
            datos: [
              { fecha: '21/12/2026', dato: '20,1111' },
              { fecha: '22/12/2026', dato: 'N/E' },
            ],
          },
          { idSerie: 'OTRA', datos: [{ fecha: '22/12/2026', dato: '1.0' }] },
        ],
      },
    };
    expect(parseBanxicoSeries(body)).toEqual([
      { currency: 'USD', date: '2026-12-22', rateMicro: 17_234_500 },
      { currency: 'EUR', date: '2026-12-21', rateMicro: 20_111_100 },
    ]);
  });

  it('respuesta rara → lista vacía', () => {
    expect(parseBanxicoSeries(null)).toEqual([]);
    expect(parseBanxicoSeries({ bmx: {} })).toEqual([]);
  });
});
