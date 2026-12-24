import { CACHE_MAX_AGE, queryClient } from '../queryClient';

describe('caché guardado en el celular', () => {
  it('no pasa del máximo de setTimeout (si no, lo restaurado se borra al instante)', () => {
    const max = 2 ** 31 - 1;
    expect(CACHE_MAX_AGE).toBeLessThanOrEqual(max);
    expect(queryClient.getDefaultOptions().queries?.gcTime).toBeLessThanOrEqual(max);
  });

  it('lo guardado dura al menos una semana', () => {
    expect(CACHE_MAX_AGE).toBeGreaterThanOrEqual(7 * 24 * 60 * 60 * 1000);
  });
});
