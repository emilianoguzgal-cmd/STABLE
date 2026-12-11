import type { TemplateKind } from '@/lib/finance';

/** Textos compartidos de los 3 tipos de gasto (formulario y pestaña Gastos). */
export const KIND_OPTIONS: { value: TemplateKind; label: string }[] = [
  { value: 'fijo', label: 'Fijos' },
  { value: 'recibo', label: 'Recibos' },
  { value: 'variable', label: 'Presupuestos' },
];

export const KIND_SINGULAR: Record<TemplateKind, string> = {
  fijo: 'Fijo',
  recibo: 'Recibo',
  variable: 'Presupuesto',
};

export const KIND_HELP: Record<TemplateKind, string> = {
  fijo: 'Mismo monto y misma fecha: renta, Netflix, gimnasio.',
  recibo:
    'Fecha fija, monto que cambia: luz, agua, gas. Estimamos el monto con tus recibos anteriores.',
  variable: 'Un tope que gastas en muchas compras: súper, gasolina.',
};

export const NAME_HINT: Record<TemplateKind, string> = {
  fijo: 'Renta, Netflix, gimnasio…',
  recibo: 'Luz, agua, gas…',
  variable: 'Súper, gasolina…',
};

export const EMPTY_TEXT: Record<TemplateKind, { title: string; body: string }> = {
  fijo: {
    title: 'Sin gastos fijos',
    body: 'Renta, internet, Netflix… lo que pagas igual cada vez.',
  },
  recibo: {
    title: 'Sin recibos',
    body: 'Luz, agua, gas… llegan en fecha fija pero cambian de monto.',
  },
  variable: { title: 'Sin presupuestos', body: 'Súper, gasolina, comida fuera…' },
};
