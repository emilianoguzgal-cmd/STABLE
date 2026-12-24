/**
 * Guías de la primera vez: qué dice cada paso y cuándo se muestra. Sin React.
 * Cada guía sale una sola vez; en Ajustes → "Ver guías otra vez" se reinician.
 */

export type GuideId = 'inicio' | 'historial' | 'metas' | 'gastos' | 'agregar';

export interface GuideStep {
  /** Elemento que se señala (GuideTarget con este id); si no está en pantalla, la tarjeta va al centro */
  target: string;
  title: string;
  body?: string;
}

export const GUIDES: Record<GuideId, readonly GuideStep[]> = {
  inicio: [
    {
      target: 'inicio.saldo',
      title: 'Esto es lo que puedes gastar',
      body: 'Ya descuenta lo que falta pagar.',
    },
    {
      target: 'inicio.cuenta',
      title: 'Lo que tienes y lo que falta pagar',
      body: 'Toca para ver el detalle.',
    },
    { target: 'tab.agregar', title: 'Toca aquí para registrar', body: 'Un gasto en dos toques.' },
  ],
  historial: [
    {
      target: 'historial.buscar',
      title: 'Busca cualquier movimiento',
      body: 'Por nombre, monto o fecha.',
    },
    { target: 'historial.periodo', title: 'Cambia de quincena o mes' },
  ],
  metas: [
    { target: 'metas.nueva', title: 'Crea una meta', body: 'Ponle cuánto y para cuándo.' },
    {
      target: 'metas.lista',
      title: 'Aparta poco a poco',
      body: 'Lo apartado ya no cuenta en tu Saldo libre.',
    },
  ],
  gastos: [
    {
      target: 'gastos.tipos',
      title: 'Tus gastos fijos y presupuestos',
      body: 'Toca uno para editarlo.',
    },
    {
      target: 'gastos.organizar',
      title: 'Más herramientas',
      body: 'Tarjetas, préstamos y grupos.',
    },
  ],
  agregar: [
    { target: 'agregar.monto', title: 'Escribe cuánto' },
    {
      target: 'agregar.categorias',
      title: 'Toca la categoría y listo',
      body: 'Se guarda al momento.',
    },
    { target: 'agregar.mas', title: 'Fecha, nota o tarjeta', body: 'Si lo necesitas, aquí.' },
  ],
};

export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[];

export function shouldShowGuide(seen: ReadonlySet<string>, id: GuideId): boolean {
  return !seen.has(id) && GUIDES[id].length > 0;
}

export interface GuideProgress {
  id: GuideId;
  index: number;
}

export type GuideAction = 'next' | 'skip';

/** Avanza la guía. Devuelve null cuando termina (por "Saltar" o por el último "Siguiente"). */
export function advanceGuide(p: GuideProgress, action: GuideAction): GuideProgress | null {
  if (action === 'skip') return null;
  const next = p.index + 1;
  return next < GUIDES[p.id].length ? { ...p, index: next } : null;
}

export function isLastStep(p: GuideProgress): boolean {
  return p.index >= GUIDES[p.id].length - 1;
}

export function stepLabel(p: GuideProgress): string {
  return `${p.index + 1} de ${GUIDES[p.id].length}`;
}

export function parseSeen(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v: unknown = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function serializeSeen(seen: ReadonlySet<string>): string {
  return JSON.stringify([...seen].sort());
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Dónde va la tarjeta: abajo del elemento si cabe, si no arriba; al centro si no hay elemento.
 * Devuelve la coordenada "top" de la tarjeta.
 */
export function placeCard(
  target: Rect | null,
  screenHeight: number,
  cardHeight: number,
  gap = 12,
  margin = 16,
): { top: number; where: 'abajo' | 'arriba' | 'centro' } {
  if (!target || target.height <= 0) {
    return { top: Math.max(margin, (screenHeight - cardHeight) / 2), where: 'centro' };
  }
  const below = target.y + target.height + gap;
  if (below + cardHeight <= screenHeight - margin) return { top: below, where: 'abajo' };
  const above = target.y - gap - cardHeight;
  if (above >= margin) return { top: above, where: 'arriba' };
  return { top: Math.max(margin, screenHeight - margin - cardHeight), where: 'centro' };
}
