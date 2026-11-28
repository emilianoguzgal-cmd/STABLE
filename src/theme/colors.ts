export interface Palette {
  primary: string;
  primaryText: string;
  primarySoft: string;
  background: string;
  card: string;
  cardAlt: string;
  text: string;
  textMuted: string;
  border: string;
  /** Verde: a favor */
  positive: string;
  positiveSoft: string;
  /** Ámbar: atención */
  warning: string;
  warningSoft: string;
  /** Rojo: SOLO vencido y sobregiro (siempre con signo o ícono) */
  danger: string;
  dangerSoft: string;
  tabBar: string;
  overlay: string;
}

export const brand = {
  celeste: '#4FB3E8',
  ink: '#14232E',
  mist: '#F5F8FA',
} as const;

export const lightPalette: Palette = {
  primary: brand.celeste,
  primaryText: '#FFFFFF',
  primarySoft: '#E3F3FC',
  background: brand.mist,
  card: '#FFFFFF',
  cardAlt: '#EDF2F6',
  text: brand.ink,
  textMuted: '#5B6B78',
  border: '#DDE5EB',
  positive: '#1F9D63',
  positiveSoft: '#E2F5EC',
  warning: '#C98A0B',
  warningSoft: '#FDF3DC',
  danger: '#D64545',
  dangerSoft: '#FBE6E6',
  tabBar: '#FFFFFF',
  overlay: 'rgba(20,35,46,0.45)',
};

export const darkPalette: Palette = {
  primary: brand.celeste,
  primaryText: '#0B1620',
  primarySoft: '#173446',
  background: '#0E1820',
  card: '#16232E',
  cardAlt: '#1D2D3A',
  text: '#E8F0F5',
  textMuted: '#93A4B1',
  border: '#26394A',
  positive: '#4CC98D',
  positiveSoft: '#143327',
  warning: '#F0B43C',
  warningSoft: '#3A2E12',
  danger: '#F07272',
  dangerSoft: '#3D1C1E',
  tabBar: '#121E28',
  overlay: 'rgba(0,0,0,0.6)',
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
