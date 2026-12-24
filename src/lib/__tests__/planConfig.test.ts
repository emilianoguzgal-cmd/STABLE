import {
  FREE_LIMITS,
  PRO_FEATURES,
  PRO_PRICING,
  canAddGoal,
  canAddGroup,
  freeGoalsLabel,
  hasFeature,
  remainingFreeGoals,
  yearlySavings,
} from '../planConfig';

describe('configuración de planes', () => {
  it('gratis: 1 grupo compartido activo; Pro ilimitados', () => {
    expect(FREE_LIMITS.maxActiveGroups).toBe(1);
    expect(canAddGroup('free', 0)).toBe(true);
    expect(canAddGroup('free', 1)).toBe(false);
    expect(canAddGroup('pro', 9)).toBe(true);
  });

  it('el plan gratis permite 1 meta activa', () => {
    expect(FREE_LIMITS.maxActiveGoals).toBe(1);
  });

  it('gratis: puede crear metas hasta el límite', () => {
    expect(canAddGoal('free', 0)).toBe(true);
    expect(canAddGoal('free', 1)).toBe(false);
    expect(canAddGoal('free', 2)).toBe(false);
    expect(canAddGoal('free', 5)).toBe(false);
  });

  it('texto del límite en singular o plural', () => {
    expect(freeGoalsLabel()).toBe('1 meta activa');
    expect(freeGoalsLabel(3)).toBe('3 metas activas');
    expect(PRO_FEATURES.metasIlimitadas.description).toBe('En Gratis tienes hasta 1 meta activa.');
  });

  it('pro: metas ilimitadas', () => {
    expect(canAddGoal('pro', 2)).toBe(true);
    expect(canAddGoal('pro', 500)).toBe(true);
  });

  it('metas gratis restantes nunca es negativo', () => {
    expect(remainingFreeGoals(0)).toBe(1);
    expect(remainingFreeGoals(1)).toBe(0);
    expect(remainingFreeGoals(4)).toBe(0);
  });

  it('todas las funciones de las secciones 3 a 8 son Pro', () => {
    const keys = Object.keys(PRO_FEATURES);
    expect(keys).toEqual(
      expect.arrayContaining([
        'tarjetas',
        'meAlcanza',
        'proyeccion',
        'gastosAnuales',
        'reparto',
        'metasIlimitadas',
        'analisis',
        'multimoneda',
        'exportar',
        'temas',
      ]),
    );
    for (const k of keys) {
      expect(hasFeature('free', k as keyof typeof PRO_FEATURES)).toBe(false);
      expect(hasFeature('pro', k as keyof typeof PRO_FEATURES)).toBe(true);
    }
  });

  it('cada función Pro explica qué hace', () => {
    for (const f of Object.values(PRO_FEATURES)) {
      expect(f.title.length).toBeGreaterThan(0);
      expect(f.description.length).toBeGreaterThan(0);
    }
  });

  it('precios en centavos: $59 al mes, $499 al año, 14 días de prueba', () => {
    expect(PRO_PRICING.monthly).toBe(5900);
    expect(PRO_PRICING.yearly).toBe(49900);
    expect(PRO_PRICING.trialDays).toBe(14);
  });

  it('ahorro anual = 12 meses − precio anual', () => {
    expect(yearlySavings()).toBe(5900 * 12 - 49900);
  });
});
