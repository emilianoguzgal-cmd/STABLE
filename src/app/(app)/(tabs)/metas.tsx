import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  EmptyState,
  ProgressBar,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { periodConfigOf, toGoalMovement } from '@/features/data/mappers';
import { useGoalMovements, useGoals, useProfile } from '@/features/data/queries';
import { useMoneyText } from '@/features/privacy';
import {
  formatShortDate,
  goalBalance,
  goalProgress,
  periodNoun,
  perPeriodContribution,
  todayIn,
} from '@/lib/finance';
import { spacing, useTheme } from '@/theme';

export default function Metas() {
  const router = useRouter();
  const money = useMoneyText();
  const { colors } = useTheme();
  const goals = useGoals();
  const movements = useGoalMovements();
  const profile = useProfile();
  if (!goals.data || !movements.data || !profile.data) return <LoadState />;

  const config = periodConfigOf(profile.data);
  const today = todayIn(profile.data.timezone);
  const movs = movements.data.map(toGoalMovement);
  const active = goals.data.filter((g) => !g.is_archived);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Metas</T>
        <Button title="Nueva" icon="add" small onPress={() => router.push('/meta/nueva')} />
      </Row>
      {active.length === 0 ? (
        <Card>
          <EmptyState
            icon="flag"
            title="Aún no tienes metas"
            body="Un fondo de emergencia, un viaje, el enganche… Aparta poquito cada periodo."
          />
          <Button title="Crear mi primera meta" onPress={() => router.push('/meta/nueva')} />
        </Card>
      ) : (
        active.map((g) => {
          const balance = goalBalance(movs, g.id);
          const pct = goalProgress(balance, g.target_amount);
          const plan = g.target_date
            ? perPeriodContribution(config, balance, g.target_amount, g.target_date, today)
            : null;
          return (
            <Card
              key={g.id}
              style={{ gap: spacing.sm }}
              onPress={() => router.push({ pathname: '/meta/[id]', params: { id: g.id } })}
              accessibilityLabel={`Meta ${g.name}, ${pct}%`}
            >
              <Row>
                <CategoryIcon icon={g.icon} color={g.color} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '700' }}>{g.name}</T>
                  <Row gap={4}>
                    <Money cents={balance} size={14} />
                    <T variant="caption">de</T>
                    <Money cents={g.target_amount} size={14} tone="muted" />
                  </Row>
                </View>
                {pct >= 100 ? (
                  <Chip label="¡Lista!" tone="positive" icon="trophy" />
                ) : (
                  <T style={{ fontWeight: '800' }}>{pct}%</T>
                )}
              </Row>
              <ProgressBar percent={pct} color={pct >= 100 ? colors.positive : colors.primary} />
              {plan !== null && pct < 100 && g.target_date ? (
                <T variant="caption">
                  Aparta {money(plan)} por {periodNoun(config)} para llegar el{' '}
                  {formatShortDate(g.target_date)}
                </T>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}
