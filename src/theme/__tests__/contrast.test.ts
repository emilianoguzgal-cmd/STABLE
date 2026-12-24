/**
 * Contraste WCAG AA en todos los temas (4 colores × claro/oscuro).
 * Texto normal ≥ 4.5:1; bordes de campos y elementos gráficos ≥ 3:1.
 */
import { ACCENT_IDS, paletteFor, type Palette } from '../colors';

function luminance(hex: string): number {
  const c = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => {
    const v = Number.parseInt(c.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

type Key = keyof Palette;
// [texto, fondo]
const TEXT: [Key, Key][] = [
  ['text', 'background'],
  ['text', 'card'],
  ['text', 'cardAlt'],
  ['textMuted', 'background'],
  ['textMuted', 'card'],
  ['textMuted', 'cardAlt'],
  ['link', 'background'],
  ['link', 'card'],
  ['link', 'cardAlt'],
  ['link', 'primarySoft'],
  ['text', 'primarySoft'],
  ['primaryText', 'primary'],
  ['headerText', 'header'],
  ['positive', 'card'],
  ['positive', 'positiveSoft'],
  ['warning', 'card'],
  ['warning', 'background'],
  ['warning', 'warningSoft'],
  ['danger', 'card'],
  ['danger', 'dangerSoft'],
  ['owed', 'card'],
  ['owed', 'background'],
  ['textMuted', 'warningSoft'],
  ['text', 'warningSoft'],
  ['text', 'positiveSoft'],
  ['text', 'dangerSoft'],
  ['text', 'tabBar'],
  ['textMuted', 'tabBar'],
  ['link', 'tabBar'],
];
const GRAPHIC: [Key, Key][] = [
  ['inputBorder', 'card'],
  ['inputBorder', 'background'],
  ['link', 'card'],
];

describe.each(ACCENT_IDS.flatMap((a) => [[a, false] as const, [a, true] as const]))(
  'tema %s (oscuro: %s)',
  (accent, dark) => {
    const p = paletteFor(dark, accent);
    it.each(TEXT)('texto %s sobre %s ≥ 4.5', (fg, bg) => {
      expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
    });
    it.each(GRAPHIC)('%s sobre %s ≥ 3', (fg, bg) => {
      expect(contrast(p[fg], p[bg])).toBeGreaterThanOrEqual(3);
    });
  },
);
