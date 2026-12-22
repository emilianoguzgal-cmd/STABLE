import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Divider,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { categoryOf, txLabel } from '@/features/data/labels';
import { useCategories, useTemplates } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { formatShortDate } from '@/lib/finance';
import { fontSize, spacing, useTheme } from '@/theme';

/**
 * De dónde sale el Saldo libre: lo que hay en la cuenta menos lo que falta pagar.
 * "Por pagar" = pagos pendientes + lo que queda de cada presupuesto (solo se muestra).
 */
export default function PorPagar() {
  const router = useRouter();
  const { colors } = useTheme();
  const cs = useCurrentSummary();
  const templates = useTemplates();
  const categories = useCategories();

  if (!cs.summary || !templates.data || !categories.data) return <LoadState />;
  const { summary } = cs;
  const pending = cs.transactions
    .filter((t) => t.type === 'gasto' && t.status === 'pendiente')
    .sort((a, b) => a.date.localeCompare(b.date));
  const budgets = summary.variables.filter((v) => v.remaining > 0);
  const isBill = (templateId: string | null) =>
    !!templateId && templates.data.find((x) => x.id === templateId)?.kind === 'recibo';

  return (
    <Screen>
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>En tu cuenta</T>
          <Money cents={summary.tengo} showIcon />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Por pagar</T>
          <Money cents={-summary.comprometido} />
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>Saldo libre</T>
          <Money cents={summary.saldoLibre} size={fontSize.lg} weight="800" />
        </Row>
        {summary.usesIncomeEstimate ? (
          <T variant="caption">
            Cuenta tu ingreso mínimo porque aún no registras lo que te pagaron.
          </T>
        ) : null}
        <Button
          title="Corregir lo que hay en mi cuenta"
          icon="pencil"
          variant="secondary"
          onPress={() => router.push('/ajuste-saldo')}
        />
      </Card>

      {pending.length > 0 ? (
        <>
          <SectionTitle>Pagos pendientes</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {pending.map((tx, i) => {
              const cat = categoryOf(tx, categories.data);
              return (
                <View key={tx.id}>
                  {i > 0 ? <Divider /> : null}
                  <ListItem
                    title={txLabel(tx, templates.data, categories.data)}
                    subtitle={formatShortDate(tx.date)}
                    left={
                      cat ? (
                        <CategoryIcon icon={cat.icon} color={cat.color} />
                      ) : (
                        <Icon name="time-outline" color={colors.textMuted} />
                      )
                    }
                    right={<Money cents={tx.amount} approx={isBill(tx.template_id)} />}
                    onPress={() => router.push({ pathname: '/pago/[id]', params: { id: tx.id } })}
                  />
                </View>
              );
            })}
          </Card>
        </>
      ) : null}

      {budgets.length > 0 ? (
        <>
          <SectionTitle>Lo que queda de tus presupuestos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {budgets.map((v, i) => (
              <View key={v.templateId}>
                {i > 0 ? <Divider /> : null}
                <ListItem title={v.name} right={<Money cents={v.remaining} />} />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {pending.length === 0 && budgets.length === 0 ? (
        <T variant="caption" align="center">
          No tienes nada por pagar en este periodo.
        </T>
      ) : null}
    </Screen>
  );
}
