import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { CategoryGrid } from '@/components/CategoryGrid';
import { DayPicker } from '@/components/DayPicker';
import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { ProGate } from '@/components/ProLocked';
import { Banner, Button, Field, OptionPill, Row, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import {
  annualKeys,
  removeAnnual,
  saveAnnual,
  useAnnualState,
  type AnnualItem,
} from '@/features/annual/data';
import { useCategories } from '@/features/data/queries';
import { useCurrentSummary } from '@/features/data/useSummary';
import { formatShortDate, nextDateFor, parseISODate } from '@/lib/finance';
import type { Cents } from '@/lib/money';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Nuevo gasto anual o editar uno (Pro). */
export default function EditarAnual() {
  return (
    <Screen edges={[]}>
      <ProGate feature="gastosAnuales">
        <AnnualFormLoader />
      </ProGate>
    </Screen>
  );
}

function AnnualFormLoader() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const navigation = useNavigation();
  const cs = useCurrentSummary();
  const state = useAnnualState(cs.profile, cs.period, cs.today);
  const existing = id ? state.items.find((i) => i.row.id === id) : undefined;
  useEffect(() => {
    navigation.setOptions({ title: id ? 'Gasto anual' : 'Nuevo gasto anual' });
  }, [id, navigation]);
  if ((id && !existing) || !cs.period) return <LoadState />;
  return (
    <AnnualForm
      key={id ?? 'nuevo'}
      id={id ?? null}
      existing={existing}
      today={cs.today}
      periodId={cs.period.id}
    />
  );
}

function AnnualForm({
  id,
  existing,
  today,
  periodId,
}: {
  id: string | null;
  existing: AnnualItem | undefined;
  today: string;
  periodId: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const categories = useCategories();
  const start = existing ? parseISODate(existing.row.due_date) : null;
  const [name, setName] = useState(existing?.row.name ?? '');
  const [amount, setAmount] = useState<Cents | null>(existing?.row.amount ?? null);
  const [month, setMonth] = useState(start?.month ?? 3);
  const [day, setDay] = useState(start?.day ?? 31);
  const [categoryId, setCategoryId] = useState<string | null>(existing?.row.category_id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dueDate = nextDateFor(month, day, today);

  const done = async () => {
    await qc.invalidateQueries({ queryKey: annualKeys.all });
    if (router.canGoBack()) router.back();
    else router.replace('/anuales');
  };

  const save = async () => {
    if (name.trim() === '') return setError('Ponle nombre.');
    if (!amount || amount <= 0) return setError('¿Cuánto es?');
    setBusy(true);
    setError(null);
    try {
      await saveAnnual(userId, id, { name, amount, dueDate, categoryId });
      await done();
    } catch {
      setError('No pudimos guardar.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await removeAnnual({ userId, periodId, expense: existing.row, saved: existing.plan.saved });
      await done();
    } catch {
      setError('No pudimos quitarlo.');
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Nombre"
        placeholder="Predial, seguro del coche…"
        value={name}
        onChangeText={setName}
        maxLength={60}
      />
      <MoneyInput label="¿Cuánto es?" value={amount} onChange={setAmount} />
      <T variant="label">¿Cuándo se paga?</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {MONTHS.map((m, i) => (
          <OptionPill
            key={m}
            label={m}
            selected={month === i + 1}
            onPress={() => setMonth(i + 1)}
          />
        ))}
      </Row>
      <DayPicker value={day} onChange={setDay} />
      <T variant="caption">Próximo pago: {formatShortDate(dueDate)}</T>
      {categories.data ? (
        <>
          <T variant="label">Categoría</T>
          <CategoryGrid
            categories={categories.data}
            selectedId={categoryId}
            onSelect={(c) => setCategoryId(c.id)}
          />
        </>
      ) : null}
      <Button title="Guardar" onPress={save} loading={busy} />
      {existing ? (
        <Button
          title={existing.plan.saved > 0 ? 'Quitar y regresar lo apartado' : 'Quitar'}
          icon="trash-outline"
          variant="ghost"
          onPress={remove}
        />
      ) : null}
    </>
  );
}
