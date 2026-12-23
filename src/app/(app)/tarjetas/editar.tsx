import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { DayPicker } from '@/components/DayPicker';
import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { ProGate } from '@/components/ProLocked';
import { Banner, Button, Card, Field, Screen, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import {
  cardKeys,
  deactivateCard,
  saveCard,
  useCardsState,
  type CardWithStatements,
} from '@/features/cards/data';
import { useProfile } from '@/features/data/queries';
import { cardOwed, dueDateFor, formatShortDate, statementCutFor, todayIn } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

/** Nueva tarjeta o editar una (Pro). */
export default function EditarTarjeta() {
  return (
    <Screen edges={[]}>
      <ProGate feature="tarjetas">
        <CardForm />
      </ProGate>
    </Screen>
  );
}

function CardForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const navigation = useNavigation();
  const profile = useProfile();
  const today = todayIn(profile.data?.timezone);
  const state = useCardsState(today);
  const existing = id ? state.cards.find((c) => c.row.id === id) : undefined;

  useEffect(() => {
    navigation.setOptions({ title: id ? 'Editar tarjeta' : 'Nueva tarjeta' });
  }, [id, navigation]);

  if (id && !existing) return <LoadState />;
  return <CardFormFields key={id ?? 'nueva'} id={id ?? null} today={today} existing={existing} />;
}

function CardFormFields({
  id,
  today,
  existing,
}: {
  id: string | null;
  today: string;
  existing: CardWithStatements | undefined;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const userId = useUserId();
  const [name, setName] = useState(existing?.row.name ?? '');
  const [bank, setBank] = useState(existing?.row.bank ?? '');
  const [cutDay, setCutDay] = useState(existing?.row.cut_day ?? 10);
  const [dueDay, setDueDay] = useState(existing?.row.due_day ?? 30);
  const [limit, setLimit] = useState<Cents | null>(existing?.row.credit_limit ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exampleCut = statementCutFor(cutDay, today);
  const exampleDue = dueDateFor(exampleCut, dueDay);
  const owed = existing ? cardOwed(existing.statements) : 0;

  const save = async () => {
    if (name.trim() === '') return setError('Ponle nombre a la tarjeta.');
    setBusy(true);
    setError(null);
    try {
      await saveCard(userId, id, { name, bank, cutDay, dueDay, creditLimit: limit });
      await qc.invalidateQueries({ queryKey: cardKeys.cards });
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch {
      setError('No pudimos guardar la tarjeta.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await deactivateCard(id);
      await qc.invalidateQueries({ queryKey: cardKeys.cards });
      router.dismissTo('/tarjetas');
    } catch {
      setError('No pudimos quitar la tarjeta.');
      setBusy(false);
    }
  };

  return (
    <>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label="Nombre"
        placeholder="Oro, Nu, Azul…"
        value={name}
        onChangeText={setName}
        maxLength={40}
      />
      <Field
        label="Banco (opcional)"
        placeholder="BBVA, Banamex…"
        value={bank}
        onChangeText={setBank}
        maxLength={40}
      />
      <DayPicker label="Día de corte" value={cutDay} onChange={setCutDay} />
      <DayPicker label="Día límite de pago" value={dueDay} onChange={setDueDay} />
      <Card style={{ gap: 2 }}>
        <T variant="caption">
          Lo que compres hasta el {formatShortDate(exampleCut)} se paga a más tardar el{' '}
          {formatShortDate(exampleDue)}.
        </T>
      </Card>
      <MoneyInput label="Límite de crédito (opcional)" value={limit} onChange={setLimit} />
      <Button title="Guardar" onPress={save} loading={busy} style={{ marginTop: spacing.sm }} />
      {id ? (
        owed > 0 ? (
          <T variant="caption" align="center">
            Para quitarla, primero paga lo que debes.
          </T>
        ) : (
          <Button title="Quitar tarjeta" icon="trash-outline" variant="ghost" onPress={remove} />
        )
      ) : null}
    </>
  );
}
