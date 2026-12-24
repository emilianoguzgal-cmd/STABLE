export interface Palette {
  primary: string;
  primaryText: string;
  primarySoft: string;
  /** Azul para enlaces, íconos y texto de acción (el celeste no contrasta sobre blanco) */
  link: string;
  /** Encabezado de Inicio */
  header: string;
  headerText: string;
  /** Logo sobre el encabezado */
  logo: string;
  background: string;
  card: string;
  cardAlt: string;
  text: string;
  textMuted: string;
  border: string;
  /** Borde de campos de texto (contraste 3:1) */
  inputBorder: string;
  /** Verde: a favor */
  positive: string;
  positiveSoft: string;
  /** Ámbar: atención */
  warning: string;
  warningSoft: string;
  /** Coral suave: montos por pagar (no es alerta; siempre con signo −) */
  owed: string;
  /** Rojo: SOLO vencido y sobregiro (siempre con signo o ícono) */
  danger: string;
  dangerSoft: string;
  tabBar: string;
  overlay: string;
  /** Sombra de tarjetas (CSS boxShadow) */
  shadow: string;
  shadowRaised: string;
}

export const brand = {
  /** Celeste del diseño original (docs/design) */
  celeste: '#38C8FD',
  ink: '#14232E',
  mist: '#F5F8FA',
} as const;

export const lightPalette: Palette = {
  primary: brand.celeste,
  primaryText: brand.ink,
  primarySoft: '#E1F5FE',
  link: '#0F6A99',
  header: brand.celeste,
  headerText: brand.ink,
  logo: '#FFFFFF',
  background: brand.mist,
  card: '#FFFFFF',
  cardAlt: '#EDF2F6',
  text: brand.ink,
  textMuted: '#52626F',
  border: '#DDE5EB',
  inputBorder: '#7A8D9A',
  positive: '#14724A',
  positiveSoft: '#E2F5EC',
  warning: '#8A5A00',
  warningSoft: '#FDF3DC',
  owed: '#BD4A34',
  danger: '#B93131',
  dangerSoft: '#FBE6E6',
  tabBar: '#FFFFFF',
  overlay: 'rgba(20,35,46,0.45)',
  shadow: '0px 1px 2px rgba(20,35,46,0.05), 0px 4px 14px rgba(20,35,46,0.05)',
  shadowRaised: '0px 6px 20px rgba(15,80,115,0.16)',
};

export const darkPalette: Palette = {
  primary: brand.celeste,
  primaryText: brand.ink,
  primarySoft: '#15394A',
  link: '#6BD5FD',
  header: '#12394B',
  headerText: '#FFFFFF',
  logo: brand.celeste,
  background: '#0E1820',
  card: '#16232E',
  cardAlt: '#1D2D3A',
  text: '#E8F0F5',
  textMuted: '#93A4B1',
  border: '#26394A',
  inputBorder: '#637889',
  positive: '#4CC98D',
  positiveSoft: '#143327',
  warning: '#F0B43C',
  warningSoft: '#3A2E12',
  owed: '#F2937C',
  danger: '#F07272',
  dangerSoft: '#3D1C1E',
  tabBar: '#121E28',
  overlay: 'rgba(0,0,0,0.6)',
  shadow: 'none',
  shadowRaised: 'none',
};

/** Colores sugeridos para íconos de categorías. */
export const categoryColors = [
  '#4FB3E8',
  '#7C83FD',
  '#F2994A',
  '#27AE60',
  '#EB5757',
  '#9B51E0',
  '#F2C94C',
  '#2D9CDB',
  '#56CCF2',
  '#6FCF97',
  '#BB6BD9',
  '#828282',
] as const;

/** Nombre de cada color (para VoiceOver), en el mismo orden. */
export const categoryColorNames: Record<(typeof categoryColors)[number], string> = {
  '#4FB3E8': 'Azul',
  '#7C83FD': 'Índigo',
  '#F2994A': 'Naranja',
  '#27AE60': 'Verde',
  '#EB5757': 'Rojo',
  '#9B51E0': 'Morado',
  '#F2C94C': 'Amarillo',
  '#2D9CDB': 'Azul fuerte',
  '#56CCF2': 'Celeste',
  '#6FCF97': 'Verde claro',
  '#BB6BD9': 'Lila',
  '#828282': 'Gris',
};

/** Mezcla dos colores hex (#RRGGBB). `amount` = cuánto del segundo (0–1). Solo para mostrar. */
export function mix(a: string, b: string, amount: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const part = (i: number) => {
    const x = Number.parseInt(a.slice(i, i + 2), 16);
    const y = Number.parseInt(b.slice(i, i + 2), 16);
    return Math.round(x + (y - x) * amount)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/**
 * Temas de color (Pro). El celeste es la identidad y el default; sin Pro siempre es celeste.
 * Solo cambia el color de acento: fondos, textos y colores de estado no cambian.
 * Contraste revisado: texto oscuro sobre el acento ≥ 6.7:1, enlaces ≥ 5.9:1 sobre blanco
 * y ≥ 7.9:1 sobre la tarjeta oscura.
 */
export type AccentId = 'celeste' | 'menta' | 'lavanda' | 'durazno';

type AccentKeys = 'primary' | 'primarySoft' | 'link' | 'header';
interface Accent {
  name: string;
  light: Pick<Palette, AccentKeys>;
  dark: Pick<Palette, AccentKeys | 'logo'>;
}

export const ACCENTS: Record<AccentId, Accent> = {
  celeste: {
    name: 'Celeste',
    light: {
      primary: brand.celeste,
      primarySoft: '#E1F5FE',
      link: '#0F6A99',
      header: brand.celeste,
    },
    dark: {
      primary: brand.celeste,
      primarySoft: '#15394A',
      link: '#6BD5FD',
      header: '#12394B',
      logo: brand.celeste,
    },
  },
  menta: {
    name: 'Menta',
    light: { primary: '#3DD6A3', primarySoft: '#DDF7EE', link: '#0B6B4D', header: '#3DD6A3' },
    dark: {
      primary: '#3DD6A3',
      primarySoft: '#123A2F',
      link: '#5FE0B4',
      header: '#0F3A2F',
      logo: '#3DD6A3',
    },
  },
  lavanda: {
    name: 'Lavanda',
    light: { primary: '#A89BFF', primarySoft: '#EEEBFF', link: '#4F3DC4', header: '#A89BFF' },
    dark: {
      primary: '#A89BFF',
      primarySoft: '#29244D',
      link: '#B8ADFF',
      header: '#28224D',
      logo: '#A89BFF',
    },
  },
  durazno: {
    name: 'Durazno',
    light: { primary: '#FFA87F', primarySoft: '#FFEDE4', link: '#A3401A', header: '#FFA87F' },
    dark: {
      primary: '#FFA87F',
      primarySoft: '#45261B',
      link: '#FFB596',
      header: '#43241A',
      logo: '#FFA87F',
    },
  },
};

export const ACCENT_IDS = Object.keys(ACCENTS) as AccentId[];

export function paletteFor(isDark: boolean, accent: AccentId): Palette {
  const base = isDark ? darkPalette : lightPalette;
  if (accent === 'celeste') return base;
  const a = ACCENTS[accent];
  return { ...base, ...(isDark ? a.dark : a.light) };
}
