import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CategoryGrid } from '@/components/CategoryGrid';
import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import { ProLocked } from '@/components/ProLocked';
import { Banner, Button, Field, OptionPill, Row, Screen, Segmented, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCategories } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { addSharedExpense } from '@/features/shared/data';
import { useShared } from '@/features/shared/hooks';
import { splitByPercent, splitEqual, splitError, type Share, type SplitType } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { useHasFeature } from '@/lib/plan';
import { spacing } from '@/theme';

/** Gasto compartido: quién pagó y cómo se divide. */
export default function GastoCompartido() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const router = useRouter();
  const me = useUserId();
  const cs = useCurrentSummary();
  const shared = useShared();
  const categories = useCategories();
  const isPro = useHasFeature('compartidasPro');
  const g = shared.groups.find((x) => x.group.id === group);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<Cents | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [paidBy, setPaidBy] = useState(me);
  const [split, setSplit] = useState<SplitType>('igual');
  const [included, setIncluded] = useState<string[] | null>(null);
  const [byAmount, setByAmount] = useState<Record<string, Cents | null>>({});
  const [byPercent, setByPercent] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (shared.loading || !categories.data) return <LoadState />;
  if (!g) {
    return (
      <Screen>
        <T align="center">Ya no estás en este grupo.</T>
      </Screen>
    );
  }
  const members = g.members;
  const people = included ?? members.map((m) => m.user_id);
  const name = (id: string) => (id === me ? 'Tú' : shared.nameOf(id));
  // Solo categorías con slug: así cada quien las cruza con las suyas
  const cats = categories.data.filter((c) => c.slug);
  const cat = cats.find((c) => c.id === categoryId) ?? null;

  const percents = members.map((m) => ({
    userId: m.user_id,
    bp: Math.round(Number((byPercent[m.user_id] ?? '').replace(',', '.') || 0) * 100),
  }));
  const shares: Share[] =
    amount === null
      ? []
      : split === 'igual'
        ? splitEqual(
            amount,
            members.map((m) => m.user_id).filter((id) => people.includes(id)),
          )
        : split === 'porcentaje'
          ? splitByPercent(amount, percents).filter((s) => s.amount > 0)
          : members
              .map((m) => ({ userId: m.user_id, amount: byAmount[m.user_id] ?? 0 }))
              .filter((s) => s.amount > 0);

  const save = async () => {
    if (description.trim() === '') return setError('¿En qué fue?');
    const err = splitError(amount, split, shares, split === 'porcentaje' ? percents : undefined);
    if (err || amount === null) return setError(err);
    if (!cs.today) return;
    setBusy(true);
    setError(null);
    try {
      await addSharedExpense({
        userId: me,
        groupId: g.group.id,
        paidBy,
        amount,
        description,
        categorySlug: cat?.slug ?? null,
        date: cs.today,
        splitType: split,
        shares,
      });
      router.back();
    } catch {
      setError('No pudimos guardar.');
      setBusy(false);
    }
  };

  const toggle = (id: string) =>
    setIncluded(people.includes(id) ? people.filter((x) => x !== id) : [...people, id]);

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="¿En qué?"
        placeholder="Súper, renta, cena…"
        value={description}
        onChangeText={setDescription}
        maxLength={60}
      />
      <MoneyInput label="Monto" value={amount} onChange={setAmount} />
      <T variant="label">¿Quién pagó?</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {members.map((m) => (
          <OptionPill
            key={m.user_id}
            label={name(m.user_id)}
            selected={paidBy === m.user_id}
            onPress={() => setPaidBy(m.user_id)}
          />
        ))}
      </Row>

      <T variant="label">¿Cómo se divide?</T>
      <Segmented
        options={[
          { value: 'igual', label: 'Igual' },
          { value: 'monto', label: 'Por monto' },
          { value: 'porcentaje', label: '%' },
        ]}
        value={split}
        onChange={setSplit}
      />
      {split !== 'igual' && !isPro ? (
        <ProLocked feature="compartidasPro" body="Dividir por monto o porcentaje es de Pro." />
      ) : split === 'igual' ? (
        <>
          <Row style={{ flexWrap: 'wrap' }}>
            {members.map((m) => (
              <OptionPill
                key={m.user_id}
                label={name(m.user_id)}
                selected={people.includes(m.user_id)}
                onPress={() => toggle(m.user_id)}
              />
            ))}
          </Row>
          {shares.length > 0 ? (
            <Row gap={4}>
              <T variant="caption">Cada quien:</T>
              <Money cents={shares[shares.length - 1]?.amount ?? 0} />
            </Row>
          ) : null}
        </>
      ) : split === 'monto' ? (
        members.map((m) => (
          <MoneyInput
            key={m.user_id}
            label={name(m.user_id)}
            value={byAmount[m.user_id] ?? null}
            onChange={(v) => setByAmount((s) => ({ ...s, [m.user_id]: v }))}
          />
        ))
      ) : (
        members.map((m) => (
          <View key={m.user_id}>
            <Field
              label={`${name(m.user_id)} (%)`}
              placeholder="0"
              value={byPercent[m.user_id] ?? ''}
              onChangeText={(t) => setByPercent((s) => ({ ...s, [m.user_id]: t }))}
              keyboardType="decimal-pad"
              maxLength={6}
            />
          </View>
        ))
      )}

      <T variant="label">Categoría</T>
      <CategoryGrid
        categories={cats}
        selectedId={categoryId}
        onSelect={(c) => setCategoryId(c.id === categoryId ? null : c.id)}
      />
      <T variant="caption">Solo tu parte cuenta en tus presupuestos.</T>
      <Button
        title="Guardar"
        onPress={save}
        loading={busy}
        disabled={split !== 'igual' && !isPro}
      />
    </Screen>
  );
}
