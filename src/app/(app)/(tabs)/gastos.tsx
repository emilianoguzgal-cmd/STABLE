import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import {
  Button,
  Card,
  CategoryIcon,
  Chip,
  Divider,
  EmptyState,
  ListItem,
  Screen,
  SectionTitle,
  Segmented,
  T,
} from '@/components/ui';
import { toFinanceTemplate, type TemplateRow } from '@/features/data/mappers';
import { useCategories, useGroups, useProfile, useTemplates } from '@/features/data/queries';
import { useMoneyText } from '@/features/privacy';
import { EMPTY_TEXT, KIND_HELP, KIND_OPTIONS, KIND_SINGULAR } from '@/features/templates/kinds';
import {
  annualAmount,
  formatShortDate,
  FREQUENCY_LABELS,
  nextDueDate,
  todayIn,
  type TemplateKind,
} from '@/lib/finance';
import { useIsPro } from '@/lib/plan';
import { spacing, useTheme } from '@/theme';
import { GuideTarget, useGuide } from '@/features/guides/GuideProvider';

/**
 * Pestaña Gastos: administrar fijos, recibos variables, presupuestos y grupos.
 * Es algo de todos los días, por eso vive en la barra inferior y no en Ajustes.
 */
export default function Gastos() {
  const router = useRouter();
  const templates = useTemplates();
  const categories = useCategories();
  const groups = useGroups();
  const profile = useProfile();
  const money = useMoneyText();
  const { colors } = useTheme();
  const [kind, setKind] = useState<TemplateKind>('fijo');
  const isPro = useIsPro();

  useGuide('gastos', !!templates.data && !!categories.data && !!groups.data && !!profile.data);
  if (!templates.data || !categories.data || !groups.data || !profile.data) return <LoadState />;

  const p = profile.data;
  const today = todayIn(p.timezone);
  const noun = p.period_type === 'quincenal' ? 'quincena' : 'mes';
  const active = templates.data.filter((t) => t.is_active);
  const ofKind = (k: TemplateKind) => active.filter((t) => t.kind === k);
  const items = ofKind(kind);

  // Cuánto se va al mes, aproximado (recibos con su último monto; presupuestos por periodo)
  const monthly = (t: TemplateRow) =>
    t.kind === 'variable'
      ? t.amount * (p.period_type === 'quincenal' ? 2 : 1)
      : Math.round(annualAmount(toFinanceTemplate(t)) / 12);
  const kindMonthly = items.reduce((acc, t) => acc + monthly(t), 0);

  const cat = (id: string | null) => categories.data.find((c) => c.id === id);

  // Solo lo que cambia de fila a fila: próximo vencimiento y las excepciones
  const subtitleOf = (t: TemplateRow) => {
    if (t.kind === 'variable') return undefined;
    const f = toFinanceTemplate(t);
    const next = f.schedule ? nextDueDate(f.schedule, today) : null;
    const parts = [
      next ? `Vence ${formatShortDate(next)}` : null,
      t.frequency && t.frequency !== 'mensual' ? FREQUENCY_LABELS[t.frequency] : null,
      t.is_autopay ? 'domiciliado' : null,
    ].filter(Boolean);
    return parts.join(' · ') || undefined;
  };

  const row = (t: TemplateRow, i: number) => {
    const c = cat(t.category_id);
    return (
      <View key={t.id}>
        {i > 0 ? <Divider /> : null}
        <ListItem
          title={t.name}
          subtitle={subtitleOf(t)}
          left={c ? <CategoryIcon icon={c.icon} color={c.color} /> : undefined}
          right={<Money cents={t.amount} approx={t.kind === 'recibo'} />}
          onPress={() => router.push({ pathname: '/config/gasto/[id]', params: { id: t.id } })}
          chevron
        />
      </View>
    );
  };

  // Fijos y recibos se agrupan por grupo (los presupuestos no tienen grupo)
  const sections =
    kind === 'variable'
      ? [{ key: 'all', title: null as string | null, items }]
      : [
          {
            key: 'sin-grupo',
            title: null as string | null,
            items: items.filter(
              (t) => !t.group_id || !groups.data.some((g) => g.id === t.group_id),
            ),
          },
          ...groups.data
            .map((g) => ({
              key: g.id,
              title: g.name as string | null,
              items: items.filter((t) => t.group_id === g.id),
            }))
            .filter((s) => s.items.length > 0),
        ].filter((s) => s.items.length > 0);

  return (
    <Screen>
      <T variant="title">Gastos</T>

      <GuideTarget id="gastos.tipos">
        <Segmented<TemplateKind>
          options={KIND_OPTIONS.map((o) => ({
            value: o.value,
            label: o.label,
          }))}
          value={kind}
          onChange={setKind}
        />
      </GuideTarget>

      <Button
        title={`Nuevo ${KIND_SINGULAR[kind].toLowerCase()}`}
        icon="add"
        onPress={() =>
          router.push({ pathname: '/config/gasto/[id]', params: { id: 'nuevo', kind } })
        }
      />

      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={kind === 'variable' ? 'cart' : kind === 'recibo' ? 'flash' : 'calendar'}
            title={EMPTY_TEXT[kind].title}
            body={KIND_HELP[kind]}
          />
        </Card>
      ) : (
        <>
          <T variant="caption">
            ≈ {money(kindMonthly)} al mes{kind === 'variable' ? ` · presupuesto por ${noun}` : ''}
          </T>
          {sections.map((s) => (
            <View key={s.key} style={{ gap: spacing.sm }}>
              {s.title ? <Chip label={s.title} tone="primary" icon="albums" /> : null}
              <Card style={{ paddingVertical: 0 }}>{s.items.map(row)}</Card>
            </View>
          ))}
        </>
      )}

      <SectionTitle>Organizar</SectionTitle>
      <GuideTarget id="gastos.organizar">
        <Card style={{ paddingVertical: 0 }}>
          <ListItem
            title="Grupos de gastos"
            left={<CategoryIcon icon="albums" color={colors.primary} />}
            onPress={() => router.push('/config/grupos')}
            chevron
          />
          <Divider />
          <ListItem
            title="Suscripciones"
            left={<CategoryIcon icon="sync" color={colors.primary} />}
            onPress={() => router.push('/suscripciones')}
            chevron
          />
          <Divider />
          <ListItem
            title="Tarjetas de crédito"
            left={<CategoryIcon icon="card" color={colors.primary} />}
            right={isPro ? undefined : <Chip label="Pro" tone="primary" />}
            onPress={() => router.push('/tarjetas')}
            chevron
          />
          <Divider />
          <ListItem
            title="Gastos anuales"
            left={<CategoryIcon icon="calendar-number" color={colors.primary} />}
            right={isPro ? undefined : <Chip label="Pro" tone="primary" />}
            onPress={() => router.push('/anuales')}
            chevron
          />
          <Divider />
          <ListItem
            title="Préstamos"
            left={<CategoryIcon icon="people" color={colors.primary} />}
            onPress={() => router.push('/prestamos')}
            chevron
          />
          <Divider />
          <ListItem
            title="Compartidos"
            left={<CategoryIcon icon="people-circle" color={colors.primary} />}
            onPress={() => router.push('/compartidos')}
            chevron
          />
        </Card>
      </GuideTarget>
    </Screen>
  );
}
