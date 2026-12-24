import { scrubEvent, scrubText } from '../errorScrub';

describe('scrubText', () => {
  it('quita montos con $ y cantidades', () => {
    expect(scrubText('No alcanza: $3,423.50 de $10,000')).toBe('No alcanza: [monto] de [monto]');
    expect(scrubText('saldo 342350 centavos')).toBe('saldo [número] centavos');
    expect(scrubText('-1,250.00 MXN')).toBe('[número] MXN');
  });
  it('quita correos', () => {
    expect(scrubText('falló ana.perez@gmail.com')).toBe('falló [correo]');
  });
  it('deja intacto un error técnico', () => {
    expect(scrubText("Cannot read property 'id' of undefined")).toBe(
      "Cannot read property 'id' of undefined",
    );
    expect(scrubText('Error 42 en paso 3')).toBe('Error 42 en paso 3');
  });
});

describe('scrubEvent', () => {
  it('quita usuario, datos extra y migas con datos; limpia los textos', () => {
    const out = scrubEvent({
      message: 'Te faltan $500',
      user: { id: 'u1', email: 'a@b.com', username: 'Ana' },
      extra: { amount: 50000 },
      request: { url: 'x', cookies: { a: '1' } },
      exception: { values: [{ type: 'Error', value: 'monto 12,345 inválido para beto@x.mx' }] },
      breadcrumbs: [
        { category: 'console', message: 'log $200' },
        {
          category: 'navigation',
          message: 'ir a /prestamos',
          data: { params: { person: 'Beto' } },
        },
      ],
      contexts: { os: { name: 'iOS' }, profile: { name: 'Ana' } },
    });
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.request).toBeUndefined();
    expect(out.message).toBe('Te faltan [monto]');
    expect(out.exception?.values?.[0]?.value).toBe('monto [número] inválido para [correo]');
    expect(out.breadcrumbs).toEqual([{ category: 'navigation', message: 'ir a /prestamos' }]);
    expect(out.contexts).toEqual({ os: { name: 'iOS' } });
  });
});
