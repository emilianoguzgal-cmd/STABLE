import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import {
  Button,
  Card,
  CategoryIcon,
  Divider,
  EmptyState,
  Field,
  IconButton,
  ListItem,
  OptionPill,
  Row,
  T,
} from '@/components/ui';
import { useCards } from '@/features/cards/data';
import { categoryOf } from '@/features/data/labels';
import type { Category, TemplateRow, TransactionRow } from '@/features/data/mappers';
import { useMoneyText } from '@/features/privacy';
import {
  EMPTY_FILTERS,
  filterChips,
  formatShortDate,
  hasActiveSearch,
  parseDayInput,
  removeFilter,
  searchMoves,
  signedAmount,
  type MoveCurrency,
  type MoveKind,
  type SearchContext,
  type SearchFilters,
} from '@/lib/finance';
import { fontSize, radius, spacing, touch, useTheme } from '@/theme';

import { templateKindsOf, toSearchable } from './searchable';

const KINDS: { value: MoveKind; label: string }[] = [
  { value: 'gasto', label: 'Gastos' },
  { value: 'ingreso', label: 'Ingresos' },
  { value: 'pago', label: 'Pagos' },
];
const CURRENCIES: MoveCurrency[] = ['MXN', 'USD', 'EUR'];

/** Barra de búsqueda con botón de filtros. */
export function SearchBar({
  filters,
  onChange,
  filtersOpen,
  onToggleFilters,
}: {
  filters: SearchFilters;
  onChange: (f: SearchFilters) => void;
  filtersOpen: boolean;
  onToggleFilters: () => void;
}) {
  const { colors } = useTheme();
  const active = filterChips(filters, NO_NAMES).filter((c) => c.key !== 'text').length;
  return (
    <Row gap={spacing.sm}>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.card,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: colors.inputBorder,
          paddingLeft: spacing.md,
          minHeight: touch,
        }}
      >
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={filters.text}
          onChangeText={(text) => onChange({ ...filters, text })}
          placeholder="Buscar"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Buscar movimientos"
          returnKeyType="search"
          autoCorrect={false}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: touch,
            color: colors.text,
            fontSize: fontSize.md,
            paddingHorizontal: spacing.sm,
          }}
        />
        {filters.text ? (
          <IconButton
            icon="close-circle"
            label="Borrar búsqueda"
            color={colors.textMuted}
            onPress={() => onChange({ ...filters, text: '' })}
          />
        ) : null}
      </View>
      <Pressable
        onPress={onToggleFilters}
        accessibilityRole="button"
        accessibilityLabel={active > 0 ? `Filtros, ${active} activos` : 'Filtros'}
        accessibilityState={{ expanded: filtersOpen }}
        style={{
          minWidth: touch,
          minHeight: touch,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 4,
          paddingHorizontal: spacing.md,
          backgroundColor: filtersOpen || active > 0 ? colors.primarySoft : colors.card,
          borderWidth: 1,
          borderColor: filtersOpen || active > 0 ? colors.link : colors.inputBorder,
        }}
      >
        <Ionicons name="options-outline" size={20} color={colors.link} />
        {active > 0 ? <T style={{ fontWeight: '700', color: colors.link }}>{active}</T> : null}
      </Pressable>
    </Row>
  );
}

const NO_NAMES = {
  category: () => undefined,
  card: () => undefined,
  money: () => '',
  date: () => '',
  periodNoun: 'quincena',
};

/** Filtros: tipo, fecha, categoría, monto, tarjeta y moneda. */
export function FilterPanel({
  filters,
  onChange,
  categories,
  periodNoun,
  onDone,
}: {
  filters: SearchFilters;
  onChange: (f: SearchFilters) => void;
  categories: readonly Category[];
  periodNoun: string;
  onDone: () => void;
}) {
  const cards = useCards();
  const range = filters.date?.preset === 'rango' ? filters.date : null;
  const [from, setFrom] = useState(range ? formatDay(range.from) : '');
  const [to, setTo] = useState(range ? formatDay(range.to) : '');
  const [showRange, setShowRange] = useState(!!range);
  const fromIso = parseDayInput(from);
  const toIso = parseDayInput(to);

  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  const applyRange = (f: string, t: string) => {
    const a = parseDayInput(f);
    const b = parseDayInput(t);
    onChange({ ...filters, date: a && b ? { preset: 'rango', from: a, to: b } : null });
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <T variant="label">Tipo</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {KINDS.map((k) => (
          <OptionPill
            key={k.value}
            label={k.label}
            selected={filters.kinds.includes(k.value)}
            onPress={() => onChange({ ...filters, kinds: toggle(filters.kinds, k.value) })}
          />
        ))}
      </Row>

      <T variant="label">Fecha</T>
      <Row style={{ flexWrap: 'wrap' }}>
        <OptionPill
          label={periodNoun === 'quincena' ? 'Esta quincena' : 'Este periodo'}
          selected={filters.date?.preset === 'periodo'}
          onPress={() => {
            setShowRange(false);
            onChange({
              ...filters,
              date: filters.date?.preset === 'periodo' ? null : { preset: 'periodo' },
            });
          }}
        />
        <OptionPill
          label="Este mes"
          selected={filters.date?.preset === 'mes'}
          onPress={() => {
            setShowRange(false);
            onChange({
              ...filters,
              date: filters.date?.preset === 'mes' ? null : { preset: 'mes' },
            });
          }}
        />
        <OptionPill
          label="Rango"
          selected={showRange}
          onPress={() => {
            const next = !showRange;
            setShowRange(next);
            if (!next && filters.date?.preset === 'rango') onChange({ ...filters, date: null });
            if (next) applyRange(from, to);
          }}
        />
      </Row>
      {showRange ? (
        <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field
              label="Desde"
              value={from}
              onChangeText={(v) => {
                setFrom(v);
                applyRange(v, to);
              }}
              placeholder="dd/mm/aaaa"
              keyboardType="numbers-and-punctuation"
              error={from && !fromIso ? 'Fecha no válida' : undefined}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Hasta"
              value={to}
              onChangeText={(v) => {
                setTo(v);
                applyRange(from, v);
              }}
              placeholder="dd/mm/aaaa"
              keyboardType="numbers-and-punctuation"
              error={to && !toIso ? 'Fecha no válida' : undefined}
            />
          </View>
        </Row>
      ) : null}

      <T variant="label">Categoría</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {categories.map((c) => (
          <OptionPill
            key={c.id}
            label={c.name}
            selected={filters.categoryIds.includes(c.id)}
            onPress={() => onChange({ ...filters, categoryIds: toggle(filters.categoryIds, c.id) })}
          />
        ))}
      </Row>

      <T variant="label">Monto</T>
      <Row gap={spacing.sm} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <MoneyInput
            label="Mínimo"
            value={filters.min}
            onChange={(min) => onChange({ ...filters, min })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <MoneyInput
            label="Máximo"
            value={filters.max}
            onChange={(max) => onChange({ ...filters, max })}
          />
        </View>
      </Row>

      {(cards.data ?? []).length > 0 ? (
        <>
          <T variant="label">Tarjeta</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {(cards.data ?? []).map((c) => (
              <OptionPill
                key={c.id}
                label={c.name}
                selected={filters.cardId === c.id}
                onPress={() =>
                  onChange({ ...filters, cardId: filters.cardId === c.id ? null : c.id })
                }
              />
            ))}
          </Row>
        </>
      ) : null}

      <T variant="label">Moneda</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {CURRENCIES.map((c) => (
          <OptionPill
            key={c}
            label={c}
            selected={filters.currency === c}
            onPress={() => onChange({ ...filters, currency: filters.currency === c ? null : c })}
          />
        ))}
      </Row>

      <Row>
        {hasActiveSearch({ ...filters, text: '' }) ? (
          <Button
            title="Quitar filtros"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => {
              setFrom('');
              setTo('');
              setShowRange(false);
              onChange({ ...EMPTY_FILTERS, text: filters.text });
            }}
          />
        ) : null}
        <Button title="Listo" style={{ flex: 1 }} onPress={onDone} />
      </Row>
    </Card>
  );
}

function formatDay(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Chips de filtros activos, cuántos y total, y la lista de resultados. */
export function SearchResults({
  filters,
  onChange,
  transactions,
  templates,
  categories,
  context,
  periodNoun,
}: {
  filters: SearchFilters;
  onChange: (f: SearchFilters) => void;
  transactions: readonly TransactionRow[];
  templates: readonly TemplateRow[];
  categories: readonly Category[];
  context: Omit<SearchContext, 'templateKinds'>;
  periodNoun: string;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const money = useMoneyText();
  const cards = useCards();

  const result = useMemo(() => {
    const items = transactions.map((t) => toSearchable(t, templates, categories));
    return searchMoves(items, filters, { ...context, templateKinds: templateKindsOf(templates) });
  }, [transactions, templates, categories, filters, context]);

  const chips = filterChips(filters, {
    category: (id) => categories.find((c) => c.id === id)?.name,
    card: (id) => cards.data?.find((c) => c.id === id)?.name,
    money,
    date: formatShortDate,
    periodNoun,
  });

  const byDay: { date: string; items: typeof result.items }[] = [];
  for (const t of result.items) {
    const last = byDay[byDay.length - 1];
    if (last && last.date === t.date) last.items.push(t);
    else byDay.push({ date: t.date, items: [t] });
  }

  return (
    <>
      {chips.length > 0 ? (
        <Row style={{ flexWrap: 'wrap' }} gap={spacing.sm}>
          {chips.map((c) => (
            <Pressable
              key={c.key}
              onPress={() => onChange(removeFilter(filters, c.key))}
              accessibilityRole="button"
              accessibilityLabel={`Quitar filtro ${c.label}`}
              hitSlop={4}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                minHeight: 36,
                paddingLeft: spacing.md,
                paddingRight: spacing.sm,
                borderRadius: radius.pill,
                backgroundColor: colors.primarySoft,
              }}
            >
              <T style={{ fontSize: fontSize.sm, fontWeight: '600', color: colors.link }}>
                {c.label}
              </T>
              <Ionicons name="close" size={16} color={colors.link} />
            </Pressable>
          ))}
        </Row>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '700' }}>
            {result.count === 1 ? '1 movimiento' : `${result.count} movimientos`}
          </T>
          <Money cents={result.total} signed weight="700" />
        </Row>
      </Card>

      {byDay.length === 0 ? (
        <Card>
          <EmptyState
            icon="search"
            title="Sin resultados"
            body="Prueba con otra palabra o quita un filtro."
          />
        </Card>
      ) : (
        byDay.map((g) => (
          <View key={g.date} style={{ gap: spacing.xs }}>
            <T variant="label">{formatShortDate(g.date)}</T>
            <Card style={{ paddingVertical: 0 }}>
              {g.items.map((t, i) => {
                const cat = categoryOf(t.row, categories);
                return (
                  <View key={t.id}>
                    {i > 0 ? <Divider /> : null}
                    <ListItem
                      title={t.label}
                      subtitle={t.currency ? t.currency : undefined}
                      left={
                        t.type === 'ingreso' ? (
                          <CategoryIcon icon="arrow-down" color={colors.positive} size={32} />
                        ) : t.type === 'ajuste' ? (
                          <CategoryIcon icon="swap-vertical" color={colors.primary} size={32} />
                        ) : cat ? (
                          <CategoryIcon icon={cat.icon} color={cat.color} size={32} />
                        ) : undefined
                      }
                      right={<Money cents={signedAmount(t)} signed />}
                      onPress={() => router.push({ pathname: '/pago/[id]', params: { id: t.id } })}
                    />
                  </View>
                );
              })}
            </Card>
          </View>
        ))
      )}
    </>
  );
}
