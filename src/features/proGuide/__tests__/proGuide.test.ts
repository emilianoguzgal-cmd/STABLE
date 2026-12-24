import { PRO_FEATURES } from '@/lib/planConfig';

import { PRO_GUIDE_STEPS, shouldOpenProGuide, stepText } from '../proGuide';

describe('guía de Pro', () => {
  it('un paso por cada función del megaprompt, en orden', () => {
    expect(PRO_GUIDE_STEPS.map((s) => s.feature)).toEqual([
      'tarjetas',
      'meAlcanza',
      'gastosAnuales',
      'reparto',
      'metasIlimitadas',
      'analisis',
      'multimoneda',
      'exportar',
      'temas',
      'compartidasPro',
    ]);
  });

  it('cada paso dice para qué sirve en una frase y lleva a una pantalla', () => {
    for (const s of PRO_GUIDE_STEPS) {
      const d = stepText(s, PRO_FEATURES[s.feature].description);
      expect(d).not.toMatch(/En Gratis/);
      expect(d.split('. ').length).toBe(1);
      expect(d.endsWith('.')).toBe(true);
      expect(s.route.startsWith('/')).toBe(true);
    }
  });

  it('se abre al volverse Pro', () => {
    expect(shouldOpenProGuide({ prev: 'free', now: 'pro', seen: true })).toBe(true);
    expect(shouldOpenProGuide({ prev: null, now: 'pro', seen: false })).toBe(true);
    expect(shouldOpenProGuide({ prev: null, now: 'pro', seen: true })).toBe(false);
    expect(shouldOpenProGuide({ prev: 'pro', now: 'pro', seen: false })).toBe(false);
    expect(shouldOpenProGuide({ prev: 'free', now: 'free', seen: false })).toBe(false);
  });
});
