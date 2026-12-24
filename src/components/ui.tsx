import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { mix } from '@/theme/colors';
import { fontSize, radius, spacing, touch, useTheme } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({
  name,
  size = 20,
  color,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.text} />;
}

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  refreshControl,
  header,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: ComponentProps<typeof ScrollView>['refreshControl'];
  /** Encabezado celeste de borde a borde; el contenido se encima un poco sobre él */
  header?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: header ? colors.header : colors.background }}
      edges={edges}
    >
      {scroll ? (
        <ScrollView
          style={{ backgroundColor: colors.background }}
          contentContainerStyle={[
            styles.screenContent,
            header ? { paddingTop: 0 } : null,
            contentStyle,
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {header ? (
            <View
              style={{
                backgroundColor: colors.header,
                marginHorizontal: -spacing.lg,
                marginBottom: -HEADER_OVERLAP - spacing.md,
                paddingHorizontal: spacing.lg,
                paddingBottom: HEADER_OVERLAP + spacing.lg,
              }}
            >
              {/* Al jalar hacia abajo en iPhone se sigue viendo celeste */}
              <View
                style={{
                  position: 'absolute',
                  top: -600,
                  left: 0,
                  right: 0,
                  height: 600,
                  backgroundColor: colors.header,
                }}
              />
              {header}
            </View>
          ) : null}
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, styles.screenContent, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Cuánto se encima la primera tarjeta sobre el encabezado. */
const HEADER_OVERLAP = 72;

type TextVariant = 'hero' | 'title' | 'subtitle' | 'body' | 'caption' | 'label';

export function T({
  children,
  variant = 'body',
  color,
  style,
  numberOfLines,
  align,
  accessibilityLabel,
  accessibilityRole,
}: {
  children: ReactNode;
  variant?: TextVariant;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  align?: TextStyle['textAlign'];
  accessibilityLabel?: string;
  accessibilityRole?: 'header' | 'text';
}) {
  const { colors } = useTheme();
  const v: Record<TextVariant, TextStyle> = {
    hero: { fontSize: fontSize.hero, fontWeight: '800', letterSpacing: -0.5 },
    title: { fontSize: fontSize.xl, fontWeight: '700' },
    subtitle: { fontSize: fontSize.lg, fontWeight: '600' },
    body: { fontSize: fontSize.md },
    caption: { fontSize: fontSize.sm, color: colors.textMuted },
    label: {
      fontSize: fontSize.sm,
      fontWeight: '600',
      color: colors.textMuted,
    },
  };
  return (
    <Text
      numberOfLines={numberOfLines}
      accessibilityLabel={accessibilityLabel}
      // Los títulos de pantalla se anuncian como encabezado en VoiceOver
      accessibilityRole={accessibilityRole ?? (variant === 'title' ? 'header' : undefined)}
      style={[
        { color: colors.text },
        v[variant],
        color ? { color } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({
  children,
  style,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { colors, isDark } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: isDark ? StyleSheet.hairlineWidth : 0,
    borderColor: colors.border,
    boxShadow: colors.shadow,
  };
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const { colors } = useTheme();
  const bg: Record<ButtonVariant, string> = {
    primary: colors.primary,
    secondary: colors.primarySoft,
    ghost: 'transparent',
    // Borrar no es rojo: el rojo se reserva para vencido y sobregiro
    danger: colors.cardAlt,
  };
  const fg: Record<ButtonVariant, string> = {
    primary: colors.primaryText,
    secondary: colors.text,
    ghost: colors.link,
    danger: colors.text,
  };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      hitSlop={small ? 4 : 0}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        {
          backgroundColor: bg[variant],
          borderRadius: radius.md,
          minHeight: small ? 44 : 52,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.lg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg[variant]} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={fg[variant]} /> : null}
          <Text
            style={{
              color: fg[variant],
              fontWeight: '700',
              fontSize: small ? fontSize.sm : fontSize.md,
              textAlign: 'center',
              flexShrink: 1,
            }}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  error,
  hint,
  secureTextEntry,
  style,
  ...props
}: TextInputProps & { label?: string; error?: string; hint?: string }) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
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
        }}
      >
        <TextInput
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={label}
          {...props}
          secureTextEntry={secureTextEntry && !visible}
          style={[
            {
              flex: 1,
              minWidth: 0,
              minHeight: 52,
              color: colors.text,
              paddingHorizontal: spacing.lg,
              fontSize: fontSize.md,
            },
            style,
          ]}
        />
        {secureTextEntry ? (
          <IconButton
            icon={visible ? 'eye-off-outline' : 'eye-outline'}
            label={visible ? 'Ocultar lo que escribes' : 'Mostrar lo que escribes'}
            color={colors.textMuted}
            onPress={() => setVisible((v) => !v)}
          />
        ) : null}
      </View>
      {error ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="alert-circle" size={16} color={colors.warning} />
          <T variant="caption" color={colors.warning} style={{ flex: 1 }}>
            {error}
          </T>
        </View>
      ) : hint ? (
        <T variant="caption">{hint}</T>
      ) : null}
    </View>
  );
}

/** Botón de solo ícono, siempre de 48 px. */
export function IconButton({
  icon,
  label,
  onPress,
  color,
  size = 24,
  disabled,
  style,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          width: touch,
          height: touch,
          borderRadius: touch / 2,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
        },
        style,
      ]}
    >
      <Ionicons name={icon} size={size} color={color ?? colors.text} />
    </Pressable>
  );
}

export function Row({
  children,
  style,
  gap = spacing.sm,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  gap?: number;
}) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
  );
}

export function Spacer({ size = spacing.md }: { size?: number }) {
  return <View style={{ height: size }} />;
}

export type Tone = 'neutral' | 'positive' | 'warning' | 'danger' | 'primary';

export function Chip({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: Tone;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  const map: Record<Tone, { bg: string; fg: string }> = {
    neutral: { bg: colors.cardAlt, fg: colors.textMuted },
    positive: { bg: colors.positiveSoft, fg: colors.positive },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    primary: { bg: colors.primarySoft, fg: colors.link },
  };
  const c = map[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        backgroundColor: c.bg,
        borderRadius: radius.pill,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
      }}
    >
      {icon ? <Ionicons name={icon} size={14} color={c.fg} /> : null}
      <Text style={{ color: c.fg, fontSize: fontSize.xs, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function ProgressBar({
  percent,
  color,
  height = 8,
}: {
  percent: number;
  color?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const p = Math.max(0, Math.min(100, percent));
  return (
    <View
      style={{ height, borderRadius: height, backgroundColor: colors.cardAlt, overflow: 'hidden' }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: p }}
    >
      <View
        style={{
          width: `${p}%`,
          height,
          borderRadius: height,
          backgroundColor: color ?? colors.primary,
        }}
      />
    </View>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  const { colors } = useTheme();
  // Con letra muy grande las opciones van una debajo de otra (no se parten las palabras)
  const stacked = useWindowDimensions().fontScale >= 1.35;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: stacked ? 'column' : 'row',
        backgroundColor: colors.cardAlt,
        borderRadius: radius.md,
        padding: 3,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={{
              flex: stacked ? undefined : 1,
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 2,
              borderRadius: radius.sm + 2,
              alignItems: 'center',
              backgroundColor: selected ? colors.card : 'transparent',
            }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={{
                color: selected ? colors.text : colors.textMuted,
                fontWeight: '700',
                fontSize: fontSize.sm,
              }}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function OptionPill({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: touch,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        borderRadius: radius.pill,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.link : colors.inputBorder,
        backgroundColor: selected ? colors.primarySoft : colors.card,
      }}
    >
      {icon || selected ? (
        <Ionicons
          name={selected ? 'checkmark' : (icon ?? 'checkmark')}
          size={16}
          color={selected ? colors.link : colors.textMuted}
        />
      ) : null}
      <Text
        style={{
          color: colors.text,
          fontWeight: selected ? '700' : '500',
          fontSize: fontSize.sm,
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CategoryIcon({
  icon,
  color,
  size = 36,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  const { colors, isDark } = useTheme();
  // Colores claros (amarillo, celeste) se oscurecen un poco para que el ícono se distinga
  const tint = isDark ? mix(color, colors.text, 0.25) : mix(color, colors.text, 0.4);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${color}26`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon as IconName} size={size * 0.5} color={tint} />
    </View>
  );
}

export function ListItem({
  title,
  subtitle,
  left,
  right,
  onPress,
  chevron,
}: {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
}) {
  const { colors } = useTheme();
  const content = (
    <>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <T numberOfLines={2} style={{ fontWeight: '600' }}>
          {title}
        </T>
        {subtitle ? (
          <T variant="caption" numberOfLines={2}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </>
  );
  const style: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.md,
  };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {content}
    </Pressable>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
      <T variant="subtitle" style={{ flex: 1 }} accessibilityRole="header">
        {children}
      </T>
      {right}
    </Row>
  );
}

export function Banner({
  tone,
  icon,
  title,
  body,
  action,
}: {
  tone: Tone;
  icon: IconName;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  const map: Record<Tone, { bg: string; fg: string }> = {
    neutral: { bg: colors.cardAlt, fg: colors.text },
    positive: { bg: colors.positiveSoft, fg: colors.positive },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    primary: { bg: colors.primarySoft, fg: colors.link },
  };
  const c = map[tone];
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderRadius: radius.md,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <Row style={{ alignItems: 'flex-start' }}>
        <Ionicons name={icon} size={20} color={c.fg} />
        <View style={{ flex: 1, gap: 2 }}>
          <T style={{ fontWeight: '700' }}>{title}</T>
          {body ? (
            <T variant="caption" color={colors.text}>
              {body}
            </T>
          ) : null}
        </View>
      </Row>
      {action}
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
      }}
    >
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
}: {
  icon: IconName;
  title: string;
  body?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.sm }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={30} color={colors.link} />
      </View>
      <T variant="subtitle" align="center">
        {title}
      </T>
      {body ? (
        <T variant="caption" align="center">
          {body}
        </T>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screenContent: { padding: spacing.lg, paddingBottom: spacing.xxl * 2, gap: spacing.md },
});
