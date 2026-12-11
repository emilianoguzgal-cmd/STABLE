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
  Row,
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
import { spacing, useTheme } from '@/theme';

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
  const totalMonthly = active.reduce((acc, t) => acc + monthly(t), 0);
  const kindMonthly = items.reduce((acc, t) => acc + monthly(t), 0);

  const cat = (id: string | null) => categories.data.find((c) => c.id === id);

  const subtitleOf = (t: TemplateRow) => {
    if (t.kind === 'variable') return `Presupuesto por ${noun}`;
    const f = toFinanceTemplate(t);
    const next = f.schedule ? nextDueDate(f.schedule, today) : null;
    const freq = t.frequency ? FREQUENCY_LABELS[t.frequency] : '';
    const parts = [
      next ? `Vence ${formatShortDate(next)}` : null,
      freq,
      t.is_autopay ? 'domiciliado' : null,
    ].filter(Boolean);
    return parts.join(' · ');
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
          right={
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Money cents={t.amount} />
              {t.kind === 'recibo' ? <T variant="caption">último recibo</T> : null}
            </View>
          }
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
          ...groups.data
            .map((g) => ({
              key: g.id,
              title: g.name as string | null,
              items: items.filter((t) => t.group_id === g.id),
            }))
            .filter((s) => s.items.length > 0),
          {
            key: 'sin-grupo',
            title: null as string | null,
            items: items.filter(
              (t) => !t.group_id || !groups.data.some((g) => g.id === t.group_id),
            ),
          },
        ].filter((s) => s.items.length > 0);
  const hasGroups = sections.some((s) => s.title !== null);

  return (
    <Screen>
      <T variant="title">Gastos</T>
      <T variant="caption">
        Se te van ≈ {money(totalMonthly)} al mes entre fijos, recibos y presupuestos.
      </T>

      <Segmented<TemplateKind>
        options={KIND_OPTIONS.map((o) => ({
          value: o.value,
          label: `${o.label} ${ofKind(o.value).length}`,
        }))}
        value={kind}
        onChange={setKind}
      />
      <T variant="caption">{KIND_HELP[kind]}</T>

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
            body={EMPTY_TEXT[kind].body}
          />
        </Card>
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">
              {items.length} {items.length === 1 ? 'gasto' : 'gastos'}
            </T>
            <T variant="caption">≈ {money(kindMonthly)} al mes</T>
          </Row>
          {sections.map((s) => (
            <View key={s.key} style={{ gap: spacing.sm }}>
              {hasGroups ? (
                <Row style={{ justifyContent: 'space-between' }}>
                  {s.title ? (
                    <Chip label={s.title} tone="primary" icon="albums" />
                  ) : (
                    <T variant="label">Sin grupo</T>
                  )}
                </Row>
              ) : null}
              <Card style={{ paddingVertical: 0 }}>{s.items.map(row)}</Card>
            </View>
          ))}
        </>
      )}

      <SectionTitle>Organizar</SectionTitle>
      <Card style={{ paddingVertical: 0 }}>
        <ListItem
          title="Grupos de gastos"
          subtitle="Junta pagos que haces el mismo día (ej. servicios de la casa)"
          left={<CategoryIcon icon="albums" color={colors.primary} />}
          onPress={() => router.push('/config/grupos')}
          chevron
        />
        <Divider />
        <ListItem
          title="Suscripciones"
          subtitle="Cuánto pagas al mes y al año"
          left={<CategoryIcon icon="sync" color={colors.primary} />}
          onPress={() => router.push('/suscripciones')}
          chevron
        />
      </Card>
    </Screen>
  );
}
