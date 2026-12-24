import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { ProLocked } from '@/components/ProLocked';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  EmptyState,
  Icon,
  ProgressBar,
  Row,
  Screen,
  T,
} from '@/components/ui';
import { periodConfigOf, toGoalMovement } from '@/features/data/mappers';
import { useGoalMovements, useGoals, useProfile } from '@/features/data/queries';
import { useMoneySpoken, useMoneyText } from '@/features/privacy';
import { goalMissing } from '@/features/goals/display';
import {
  formatShortDate,
  goalBalance,
  goalProgress,
  periodNoun,
  perPeriodContribution,
  todayIn,
} from '@/lib/finance';
import { usePlan } from '@/lib/plan';
import { canAddGoal, freeGoalsLabel } from '@/lib/planConfig';
import { fontSize, spacing, useTheme } from '@/theme';
import { GuideTarget, useGuide } from '@/features/guides/GuideProvider';

export default function Metas() {
  const router = useRouter();
  const money = useMoneyText();
  const spoken = useMoneySpoken();
  const { colors } = useTheme();
  const goals = useGoals();
  const movements = useGoalMovements();
  const profile = useProfile();
  const plan = usePlan();
  useGuide('metas', !!goals.data && !!movements.data && !!profile.data);
  if (!goals.data || !movements.data || !profile.data) return <LoadState />;

  const config = periodConfigOf(profile.data);
  const today = todayIn(profile.data.timezone);
  const movs = movements.data.map(toGoalMovement);
  const active = goals.data.filter((g) => !g.is_archived);
  const canAdd = canAddGoal(plan, active.length);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="title">Metas</T>
        <GuideTarget id="metas.nueva">
          <Button
            title="Nueva"
            icon={canAdd ? 'add' : 'lock-closed'}
            small
            onPress={() =>
              canAdd
                ? router.push('/meta/nueva')
                : router.push({ pathname: '/pro', params: { de: 'metasIlimitadas' } })
            }
          />
        </GuideTarget>
      </Row>
      {!canAdd ? (
        <ProLocked
          feature="metasIlimitadas"
          compact
          body={`Con el plan gratis tienes hasta ${freeGoalsLabel()}.`}
        />
      ) : null}
      <GuideTarget id="metas.lista" style={{ gap: spacing.md }}>
        {active.length === 0 ? (
          <Card>
            <EmptyState
              icon="flag"
              title="Aún no tienes metas"
              body="Fondo de emergencia, viaje, enganche…"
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
                accessibilityLabel={`Meta ${g.name}, ${spoken(balance)} de ${spoken(g.target_amount)}, ${pct}%`}
              >
                <Row gap={spacing.md}>
                  <CategoryIcon icon={g.icon} color={g.color} size={44} />
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }} numberOfLines={2}>
                      {g.name}
                    </T>
                    <Row gap={6} style={{ flexWrap: 'wrap', alignItems: 'baseline' }}>
                      <Money cents={balance} size={fontSize.xl} weight="700" />
                      <T variant="caption">de {money(g.target_amount)}</T>
                    </Row>
                  </View>
                  {pct >= 100 ? (
                    <Chip label="¡Lista!" tone="positive" icon="trophy" />
                  ) : (
                    <Icon name="chevron-forward" size={20} color={colors.textMuted} />
                  )}
                </Row>
                <ProgressBar
                  percent={pct}
                  color={pct >= 100 ? colors.positive : colors.primary}
                  height={12}
                />
                {/* Una sola línea: lo que hay que hacer si tiene fecha; si no, lo que falta */}
                {pct < 100 ? (
                  plan !== null && g.target_date ? (
                    <T style={{ fontWeight: '600' }}>
                      Aparta {money(plan)} por {periodNoun(config)} para el{' '}
                      {formatShortDate(g.target_date)}
                    </T>
                  ) : (
                    <T style={{ fontWeight: '600' }}>
                      Te faltan {money(goalMissing(balance, g.target_amount))}
                    </T>
                  )
                ) : null}
              </Card>
            );
          })
        )}
      </GuideTarget>
    </Screen>
  );
}
