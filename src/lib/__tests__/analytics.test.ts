import { sanitizeProps, setAnalyticsSink, track } from '../analytics';

describe('analítica', () => {
  afterEach(() => setAnalyticsSink(null));

  it('sin llave (sin sink) no hace nada ni truena', () => {
    expect(() => track('expense_added', { kind: 'suelto' })).not.toThrow();
  });

  it('nunca manda montos ni datos personales', () => {
    expect(
      sanitizeProps({
        kind: 'variable',
        amount: 1234,
        amount_changed: true,
        saldo_libre: 1,
        email: 'a@b.mx',
        goal_name: 'Viaje',
        note: 'x',
        count: 3,
      }),
    ).toEqual({ kind: 'variable', count: 3 });
  });

  it('manda los eventos al sink ya limpios', () => {
    const sink = jest.fn();
    setAnalyticsSink(sink);
    track('payment_marked_paid', { source: 'swipe', amount: 500 });
    expect(sink).toHaveBeenCalledWith('payment_marked_paid', { source: 'swipe' });
  });

  it('si el sink falla, la app sigue', () => {
    setAnalyticsSink(() => {
      throw new Error('red');
    });
    expect(() => track('period_closed')).not.toThrow();
  });
});
