import {
  spokenMoney,
  centsToInput,
  divCeil,
  divFloor,
  formatCompact,
  formatMoney,
  parseMoneyInput,
  percentOf,
  pesos,
} from '../money';

describe('montos para VoiceOver', () => {
  it('"3 mil 423 pesos"', () => {
    expect(spokenMoney(342300)).toBe('3 mil 423 pesos');
    expect(spokenMoney(100)).toBe('1 peso');
    expect(spokenMoney(0)).toBe('0 pesos');
    expect(spokenMoney(5050)).toBe('50 pesos con 50 centavos');
    expect(spokenMoney(1)).toBe('0 pesos con 1 centavo');
    expect(spokenMoney(-259900)).toBe('menos 2 mil 599 pesos');
    expect(spokenMoney(45000, { signed: true })).toBe('más 450 pesos');
    expect(spokenMoney(100000000)).toBe('1 millón de pesos');
    expect(spokenMoney(250050000)).toBe('2 millones 500 mil 500 pesos');
    expect(spokenMoney(1500000)).toBe('15 mil pesos');
    expect(spokenMoney(2000, { currency: 'USD' })).toBe('20 dólares');
  });
});

describe('money', () => {
  it('formatea en MXN con comas', () => {
    expect(formatMoney(123400)).toBe('$1,234');
    expect(formatMoney(123450)).toBe('$1,234.50');
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(-50000)).toBe('−$500');
    expect(formatMoney(100000000)).toBe('$1,000,000');
    expect(formatMoney(5000, { signed: true })).toBe('+$50');
    expect(formatMoney(5000, { forceCents: true })).toBe('$50.00');
  });

  it('lee lo que escribe el usuario sin floats', () => {
    expect(parseMoneyInput('1,234.5')).toBe(123450);
    expect(parseMoneyInput('$ 80')).toBe(8000);
    expect(parseMoneyInput('0.1')).toBe(10);
    expect(parseMoneyInput('99.99')).toBe(9999);
    expect(parseMoneyInput('12.345')).toBeNull();
    expect(parseMoneyInput('abc')).toBeNull();
    expect(parseMoneyInput('')).toBeNull();
    expect(parseMoneyInput('-20')).toBe(-2000);
  });

  it('convierte a texto editable', () => {
    expect(centsToInput(123450)).toBe('1234.50');
    expect(centsToInput(8000)).toBe('80');
  });

  it('divide sin floats', () => {
    expect(divCeil(1000, 3)).toBe(334);
    expect(divFloor(1000, 3)).toBe(333);
    expect(pesos(10000)).toBe(1000000);
    expect(percentOf(50, 200)).toBe(25);
  });

  it('formato compacto', () => {
    expect(formatCompact(85000)).toBe('$850');
    expect(formatCompact(123400)).toBe('$1.2k');
    expect(formatCompact(1500000)).toBe('$15k');
  });

  it('rechaza montos no enteros', () => {
    expect(() => formatMoney(1.5)).toThrow();
  });
});
