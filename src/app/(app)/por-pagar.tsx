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
    <Screen contentStyle={{ gap: spacing.lg }}>
      <Card style={{ gap: spacing.lg }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>En tu cuenta</T>
          <Money cents={summary.tengo} showIcon />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T>Por pagar</T>
          <Money
            cents={-summary.comprometido}
            style={summary.comprometido > 0 ? { color: colors.owed } : undefined}
          />
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>Saldo libre</T>
          <Money cents={summary.saldoLibre} size={fontSize.lg} weight="800" />
        </Row>
        {summary.usesIncomeEstimate ? <T variant="caption">Incluye tu ingreso mínimo</T> : null}
        <Button
          title="Editar saldo"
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

      {cs.cardDues.length > 0 ? (
        <>
          <SectionTitle>Tarjetas</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {cs.cardDues.map((d, i) => (
              <View key={`${d.cardId}-${d.cutDate}`}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={d.cardName}
                  subtitle={`Paga antes del ${formatShortDate(d.dueDate)}`}
                  left={<CategoryIcon icon="card" color={colors.primary} />}
                  right={<Money cents={d.amount} />}
                  onPress={() =>
                    router.push({
                      pathname: '/tarjetas/pagar',
                      params: { id: d.cardId, cut: d.cutDate },
                    })
                  }
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {summary.committedAnnual > 0 ? (
        <>
          <SectionTitle>Gastos anuales</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            <ListItem
              title="Apartar este periodo"
              left={<CategoryIcon icon="calendar-number" color={colors.primary} />}
              right={<Money cents={summary.committedAnnual} />}
              onPress={() => router.push('/anuales')}
              chevron
            />
          </Card>
        </>
      ) : null}

      {summary.committedLoans > 0 ? (
        <>
          <SectionTitle>Préstamos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            <ListItem
              title="Lo que debes pagar"
              left={<CategoryIcon icon="people" color={colors.primary} />}
              right={<Money cents={summary.committedLoans} />}
              onPress={() => router.push('/prestamos')}
              chevron
            />
          </Card>
        </>
      ) : null}

      {summary.committedShared > 0 ? (
        <>
          <SectionTitle>Grupos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            <ListItem
              title="Lo que debes en tus grupos"
              left={<CategoryIcon icon="people-circle" color={colors.primary} />}
              right={<Money cents={summary.committedShared} />}
              onPress={() => router.push('/compartidos')}
              chevron
            />
          </Card>
        </>
      ) : null}

      {budgets.length > 0 ? (
        <>
          <SectionTitle>Presupuestos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {budgets.map((v, i) => (
              <View key={v.templateId}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={v.name}
                  right={
                    <Row gap={4}>
                      <T color={colors.textMuted}>Quedan</T>
                      <Money cents={v.remaining} />
                    </Row>
                  }
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {pending.length === 0 &&
      budgets.length === 0 &&
      cs.cardDues.length === 0 &&
      summary.committedAnnual === 0 &&
      summary.committedLoans === 0 &&
      summary.committedShared === 0 ? (
        <T variant="caption" align="center">
          Nada por pagar
        </T>
      ) : null}
    </Screen>
  );
}
