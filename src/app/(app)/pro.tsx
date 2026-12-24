import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  Icon,
  Row,
  Screen,
  T,
  type IconName,
} from '@/components/ui';
import { formatMoney } from '@/lib/money';
import { useIsPro } from '@/lib/plan';
import { PRO_FEATURES, PRO_PRICING, freeGoalsLabel, yearlySavings } from '@/lib/planConfig';
import { fontSize, radius, spacing, useTheme } from '@/theme';

type Billing = 'mensual' | 'anual';

const FREE_ITEMS = [
  'Saldo libre y por día',
  'Gastos fijos, recibos y presupuestos',
  `Hasta ${freeGoalsLabel()}`,
  'Historial y revisión semanal',
  'Préstamos y alertas de presupuesto',
  '1 grupo compartido (partes iguales)',
  'Movimientos en CSV',
];

/** Planes: Gratis vs Pro. El cobro aún no existe ("Próximamente"). */
export default function Planes() {
  const { colors } = useTheme();
  const isPro = useIsPro();
  const router = useRouter();
  const [billing, setBilling] = useState<Billing>('anual');

  const option = (value: Billing, title: string, price: string, note?: string) => {
    const selected = billing === value;
    return (
      <Card
        onPress={() => setBilling(value)}
        accessibilityLabel={`${title} ${price}`}
        style={{
          flex: 1,
          gap: 4,
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? colors.link : colors.border,
        }}
      >
        <T variant="label">{title}</T>
        <T style={{ fontWeight: '800', fontSize: fontSize.xl }}>{price}</T>
        {note ? <Chip label={note} tone="positive" /> : null}
      </Card>
    );
  };

  return (
    <Screen edges={[]}>
      {isPro ? (
        <>
          <Banner tone="positive" icon="sparkles" title="Tienes Pro (simulado)" />
          <Button
            title="Ver guía de Pro"
            icon="compass-outline"
            variant="secondary"
            onPress={() => router.push('/pro-guia')}
          />
        </>
      ) : null}

      <View style={{ gap: spacing.xs }}>
        <T variant="title">STABL Pro</T>
        <T variant="caption">{PRO_PRICING.trialDays} días gratis. Cancela cuando quieras.</T>
      </View>

      <Row gap={spacing.md} style={{ alignItems: 'stretch' }}>
        {option('mensual', 'Mensual', `${formatMoney(PRO_PRICING.monthly)}/mes`)}
        {option(
          'anual',
          'Anual',
          `${formatMoney(PRO_PRICING.yearly)}/año`,
          `Ahorras ${formatMoney(yearlySavings())}`,
        )}
      </Row>

      <Button title="Próximamente" disabled onPress={() => undefined} />

      <T variant="subtitle">Con Pro</T>
      <Card style={{ paddingVertical: spacing.sm }}>
        {Object.values(PRO_FEATURES).map((f, i) => (
          <View key={f.title}>
            {i > 0 ? <Divider /> : null}
            <Row gap={spacing.md} style={{ paddingVertical: spacing.md, alignItems: 'flex-start' }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: radius.pill,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={f.icon as IconName} size={18} color={colors.link} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontWeight: '700' }}>{f.title}</T>
                <T variant="caption">{f.description}</T>
              </View>
            </Row>
          </View>
        ))}
      </Card>

      <T variant="subtitle">Gratis, siempre</T>
      <Card style={{ gap: spacing.sm }}>
        {FREE_ITEMS.map((item) => (
          <Row key={item} gap={spacing.sm}>
            <Icon name="checkmark" size={18} color={colors.positive} />
            <T style={{ flex: 1 }}>{item}</T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
