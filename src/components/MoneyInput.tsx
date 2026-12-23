import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { centsToInput, parseMoneyInput, type Cents } from '@/lib/money';
import { fontSize, radius, spacing, useTheme } from '@/theme';

import { T } from './ui';

/**
 * Captura de montos: el texto se convierte a centavos enteros sin pasar por floats.
 * `value` es null cuando está vacío o no es válido.
 */
export function MoneyInput({
  value,
  onChange,
  label,
  error,
  big,
  symbol = '$',
  autoFocus,
  placeholder = '0',
  onSubmitEditing,
  allowNegative,
}: {
  value: Cents | null;
  onChange: (cents: Cents | null) => void;
  label?: string;
  error?: string;
  big?: boolean;
  /** Símbolo de la moneda (US$, €); por defecto pesos */
  symbol?: string;
  autoFocus?: boolean;
  placeholder?: string;
  onSubmitEditing?: TextInputProps['onSubmitEditing'];
  allowNegative?: boolean;
}) {
  const { colors } = useTheme();
  const [text, setText] = useState(value === null ? '' : centsToInput(value));

  // Si el valor cambia desde fuera (atajos), se refleja en el texto (estado derivado)
  const [prevValue, setPrevValue] = useState(value);
  if (value !== prevValue) {
    setPrevValue(value);
    if (parseMoneyInput(text) !== value) setText(value === null ? '' : centsToInput(value));
  }

  const handle = (t: string) => {
    const clean = t.replace(allowNegative ? /[^\d.,-]/g : /[^\d.,]/g, '');
    setText(clean);
    const parsed = parseMoneyInput(clean);
    onChange(parsed !== null && (allowNegative || parsed >= 0) ? parsed : null);
  };

  return (
    <View style={{ gap: 6 }}>
      {label ? <T variant="label">{label}</T> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.card,
          borderRadius: radius.md,
          borderWidth: error ? 2 : 1,
          borderColor: error ? colors.warning : colors.inputBorder,
          minHeight: 52,
          paddingHorizontal: spacing.md,
        }}
      >
        <T
          style={{ fontSize: big ? fontSize.hero : fontSize.md, fontWeight: big ? '800' : '600' }}
          color={colors.textMuted}
        >
          {symbol}
        </T>
        <TextInput
          value={text}
          onChangeText={handle}
          keyboardType={allowNegative ? 'numbers-and-punctuation' : 'decimal-pad'}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          autoFocus={autoFocus}
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={label ?? 'Monto'}
          style={{
            flex: 1,
            minWidth: 0,
            color: colors.text,
            fontSize: big ? fontSize.hero : fontSize.md,
            fontWeight: big ? '800' : '600',
            paddingVertical: big ? spacing.md : spacing.md,
            paddingHorizontal: spacing.xs,
          }}
        />
      </View>
      {error ? (
        <T variant="caption" color={colors.warning}>
          {error}
        </T>
      ) : null}
    </View>
  );
}
