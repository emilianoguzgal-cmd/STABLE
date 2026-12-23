import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { ProLocked } from '@/components/ProLocked';
import { Banner, Button, Field, OptionPill, Row, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useGoals } from '@/features/data/queries';
import { createGoal } from '@/features/goals/mutations';
import { clampedDate, parseISODate, todayIn } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { usePlan } from '@/lib/plan';
import { FREE_LIMITS, canAddGoal } from '@/lib/planConfig';

const MONTHS = [0, 3, 6, 12, 24] as const;

export default function NuevaMeta() {
  const goals = useGoals();
  const plan = usePlan();
  if (!goals.data) return <LoadState />;
  const active = goals.data.filter((g) => !g.is_archived).length;
  if (!canAddGoal(plan, active))
    return (
      <Screen edges={[]}>
        <ProLocked
          feature="metasIlimitadas"
          body={`Con el plan gratis tienes hasta ${FREE_LIMITS.maxActiveGoals} metas activas. Archiva una o pásate a Pro.`}
        />
      </Screen>
    );
  return <NewGoalForm />;
}

function NewGoalForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const [name, setName] = useState('');
  const [target, setTarget] = useState<Cents | null>(null);
  const [months, setMonths] = useState<(typeof MONTHS)[number]>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (name.trim() === '') return setError('Ponle nombre a tu meta.');
    if (!target || target <= 0) return setError('¿Cuánto quieres juntar?');
    setBusy(true);
    try {
      const t = parseISODate(todayIn());
      await createGoal({
        userId,
        name,
        target,
        targetDate: months > 0 ? clampedDate(t.year, t.month + months, t.day) : null,
      });
      await qc.invalidateQueries({ queryKey: ['goals'] });
      router.back();
    } catch {
      setError('No pudimos crear la meta.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Nombre"
        placeholder="Fondo de emergencia"
        value={name}
        onChangeText={setName}
        maxLength={60}
      />
      <MoneyInput label="¿Cuánto quieres juntar?" value={target} onChange={setTarget} />
      <T variant="label">¿Para cuándo? (opcional)</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {MONTHS.map((m) => (
          <OptionPill
            key={m}
            label={m === 0 ? 'Sin fecha' : `En ${m} meses`}
            selected={months === m}
            onPress={() => setMonths(m)}
          />
        ))}
      </Row>
      <T variant="caption">Con fecha te decimos cuánto apartar cada periodo para llegar.</T>
      <Button title="Crear meta" onPress={save} loading={busy} />
    </Screen>
  );
}
