import {
  GUIDES,
  GUIDE_IDS,
  advanceGuide,
  isLastStep,
  parseSeen,
  placeCard,
  serializeSeen,
  shouldShowGuide,
  stepLabel,
} from '../guides';

describe('guías de la primera vez', () => {
  it('cada pantalla tiene de 2 a 4 pasos con textos cortos', () => {
    expect(GUIDE_IDS.sort()).toEqual(['agregar', 'gastos', 'historial', 'inicio', 'metas']);
    for (const id of GUIDE_IDS) {
      expect(GUIDES[id].length).toBeGreaterThanOrEqual(2);
      expect(GUIDES[id].length).toBeLessThanOrEqual(4);
      for (const s of GUIDES[id]) {
        expect(s.title.split(' ').length).toBeLessThanOrEqual(8);
        expect((s.body ?? '').length).toBeLessThanOrEqual(45);
      }
    }
  });

  it('los ejemplos del megaprompt están en Inicio', () => {
    expect(GUIDES.inicio.map((s) => s.title)).toEqual([
      'Esto es lo que puedes gastar',
      'Lo que tienes y lo que falta pagar',
      'Toca aquí para registrar',
    ]);
  });

  it('sale una sola vez', () => {
    expect(shouldShowGuide(new Set(), 'inicio')).toBe(true);
    expect(shouldShowGuide(new Set(['inicio']), 'inicio')).toBe(false);
    expect(shouldShowGuide(new Set(['inicio']), 'metas')).toBe(true);
  });

  it('Siguiente avanza y termina en el último; Saltar termina', () => {
    let p = advanceGuide({ id: 'inicio', index: 0 }, 'next');
    expect(p).toEqual({ id: 'inicio', index: 1 });
    expect(stepLabel(p!)).toBe('2 de 3');
    p = advanceGuide(p!, 'next');
    expect(isLastStep(p!)).toBe(true);
    expect(advanceGuide(p!, 'next')).toBeNull();
    expect(advanceGuide({ id: 'inicio', index: 0 }, 'skip')).toBeNull();
  });

  it('guarda y lee lo visto (tolera basura)', () => {
    expect(parseSeen(serializeSeen(new Set(['metas', 'inicio'])))).toEqual(
      new Set(['inicio', 'metas']),
    );
    expect(parseSeen(null).size).toBe(0);
    expect(parseSeen('{no json').size).toBe(0);
    expect(parseSeen('[1,"inicio"]')).toEqual(new Set(['inicio']));
  });

  it('la tarjeta va abajo, arriba o al centro', () => {
    expect(placeCard({ x: 0, y: 100, width: 300, height: 50 }, 800, 150)).toEqual({
      top: 162,
      where: 'abajo',
    });
    expect(placeCard({ x: 0, y: 700, width: 300, height: 60 }, 800, 150)).toEqual({
      top: 538,
      where: 'arriba',
    });
    expect(placeCard(null, 800, 150)).toEqual({ top: 325, where: 'centro' });
  });
});
