/**
 * Textos para VoiceOver. Sin React.
 */

/** Descripción en texto de una gráfica de barras: valores, el más alto y el promedio. */
export function describeBars(args: {
  title: string;
  labels: readonly string[];
  values: readonly number[];
  speak: (v: number) => string;
  average?: number;
}): string {
  const { title, labels, values, speak, average } = args;
  if (values.length === 0) return `${title}. Sin datos.`;
  const items = values.map((v, i) => `${labels[i] ?? ''}: ${speak(v)}`).join('; ');
  let maxI = 0;
  values.forEach((v, i) => {
    if (v > (values[maxI] ?? 0)) maxI = i;
  });
  let text = `${title}. ${items}. Más alto: ${labels[maxI] ?? ''}.`;
  if (average && average > 0) text += ` Promedio: ${speak(average)}.`;
  return text;
}
