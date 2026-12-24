import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { T } from '@/components/ui';
import { describeBars } from '@/lib/a11y';
import { spacing, useTheme } from '@/theme';

/**
 * Gráficas simples con react-native-svg (funcionan en Expo Go).
 * Una sola serie y un solo tono: el resaltado (mes actual o el que tocas) en color fuerte,
 * los demás más claros. Barras delgadas con punta redondeada de 4px y base recta.
 */

/** Barra con esquinas superiores redondeadas, anclada en la base. */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  if (h <= 0) return '';
  return [
    `M${x},${y + h}`,
    `L${x},${y + rr}`,
    `Q${x},${y} ${x + rr},${y}`,
    `L${x + w - rr},${y}`,
    `Q${x + w},${y} ${x + w},${y + rr}`,
    `L${x + w},${y + h}`,
    'Z',
  ].join(' ');
}

export function MonthBars({
  values,
  labels,
  average,
  format,
  speak,
  title,
  height = 150,
}: {
  values: readonly number[];
  labels: readonly string[];
  /** Línea punteada de promedio (opcional) */
  average?: number;
  /** Texto del monto de una barra */
  format: (v: number) => string;
  /** Cómo se lee un monto en VoiceOver ("3 mil 423 pesos") */
  speak: (v: number) => string;
  /** Qué muestra la gráfica (para la descripción en texto) */
  title: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const last = values.length - 1;
  const [selected, setSelected] = useState(last);
  const [width, setWidth] = useState(0);
  const max = Math.max(1, ...values, average ?? 0);
  const slot = values.length > 0 ? width / values.length : 0;
  const barW = Math.min(28, Math.max(8, slot * 0.5));
  const y = (v: number) => height - (v / max) * (height - 8);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const current = values[selected] ?? 0;

  return (
    <View style={{ gap: spacing.xs }}>
      <T variant="caption">
        {labels[selected]} · <T style={{ fontWeight: '700' }}>{format(current)}</T>
      </T>
      {/* VoiceOver lee la gráfica completa como texto (cada mes, el más alto y el promedio) */}
      <View
        onLayout={onLayout}
        style={{ height }}
        accessible
        accessibilityRole="image"
        accessibilityLabel={describeBars({ title, labels, values, speak, average })}
      >
        {width > 0 ? (
          <Svg width={width} height={height}>
            <Line
              x1={0}
              x2={width}
              y1={height - 0.5}
              y2={height - 0.5}
              stroke={colors.border}
              strokeWidth={1}
            />
            {values.map((v, i) => (
              <Path
                key={i}
                d={barPath(i * slot + (slot - barW) / 2, y(v), barW, height - y(v), 4)}
                fill={colors.link}
                opacity={i === selected ? 1 : 0.35}
              />
            ))}
            {average && average > 0 ? (
              <Line
                x1={0}
                x2={width}
                y1={y(average)}
                y2={y(average)}
                stroke={colors.textMuted}
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            ) : null}
          </Svg>
        ) : null}
        {/* Zonas táctiles más grandes que la barra */}
        <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>
          {values.map((v, i) => (
            <Pressable
              key={i}
              style={{ flex: 1 }}
              onPress={() => setSelected(i)}
              accessibilityRole="button"
              accessibilityLabel={`${labels[i]}: ${speak(v)}`}
              accessibilityState={{ selected: i === selected }}
            />
          ))}
        </View>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {labels.map((l, i) => (
          <T
            key={i}
            variant="caption"
            align="center"
            style={{ flex: 1, fontWeight: i === selected ? '700' : '400' }}
          >
            {l}
          </T>
        ))}
      </View>
      {average && average > 0 ? <T variant="caption">- - - Promedio: {format(average)}</T> : null}
    </View>
  );
}

/** Mini barras (tendencia de una categoría): la última resaltada. Sin ejes. */
export function SparkBars({
  values,
  width = 84,
  height = 28,
}: {
  values: readonly number[];
  width?: number;
  height?: number;
}) {
  const { colors } = useTheme();
  const max = Math.max(1, ...values);
  const slot = width / Math.max(1, values.length);
  const barW = Math.max(4, slot - 4);
  return (
    // El texto de la fila ya describe los montos; la gráfica es decorativa para lectores de pantalla
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height}>
        {values.map((v, i) => {
          const h = Math.max(v > 0 ? 2 : 0, (v / max) * height);
          return (
            <Path
              key={i}
              d={barPath(i * slot + 1, height - h, barW, h, 2)}
              fill={colors.link}
              opacity={i === values.length - 1 ? 1 : 0.35}
            />
          );
        })}
      </Svg>
    </View>
  );
}
