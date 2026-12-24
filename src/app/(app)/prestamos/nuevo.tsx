import { useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Field, OptionPill, Row, Screen, Segmented, T } from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCurrentSummary } from '@/features/data/useSummary';
import { createLoan } from '@/features/loans/data';
import { track } from '@/lib/analytics';
import { addDays, formatShortDate, parseDayInput, type LoanDirection } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

type DueChoice = 'none' | '7' | '15' | '30' | 'otra';
const DUE: { value: DueChoice; label: string }[] = [
  { value: 'none', label: 'Sin fecha' },
  { value: '7', label: '1 semana' },
  { value: '15', label: '15 días' },
  { value: '30', label: '1 mes' },
  { value: 'otra', label: 'Otra' },
];

/** Nuevo préstamo: "Le presté" o "Me prestaron". */
export default function NuevoPrestamo() {
  const router = useRouter();
  const userId = useUserId();
  const cs = useCurrentSummary();
  const [direction, setDirection] = useState<LoanDirection>('le_preste');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState<Cents | null>(null);
  const [dayOffset, setDayOffset] = useState(0);
  const [due, setDue] = useState<DueChoice>('none');
  const [dueText, setDueText] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cs.period) return <LoadState />;
  const period = cs.period;
  // Fecha: hoy, ayer o antier, sin salir del periodo actual (como al agregar un gasto)
  const dateOptions = [0, 1, 2]
    .map((o) => ({ offset: o, date: addDays(cs.today, -o) }))
    .filter((d) => d.date >= period.start_date);
  const date = dateOptions.find((d) => d.offset === dayOffset)?.date ?? cs.today;
  const dueDate =
    due === 'none' ? null : due === 'otra' ? parseDayInput(dueText) : addDays(date, Number(due));

  const save = async () => {
    if (person.trim() === '') return setError('¿Con quién?');
    if (!amount || amount <= 0) return setError('Escribe el monto.');
    if (due === 'otra' && !dueDate) return setError('Escribe la fecha como dd/mm/aaaa.');
    if (dueDate && dueDate < date) return setError('La fecha de pago va después.');
    setBusy(true);
    setError(null);
    try {
      await createLoan({
        userId,
        periodId: period.id,
        direction,
        person,
        amount,
        date,
        dueDate,
        note: note || null,
      });
      track('loan_created', { direction, with_due_date: dueDate !== null });
      if (router.canGoBack()) router.back();
      else router.replace('/prestamos');
    } catch {
      setError('No pudimos guardar.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]} contentStyle={{ gap: spacing.lg }}>
      <Segmented
        options={[
          { value: 'le_preste', label: 'Le presté' },
          { value: 'me_prestaron', label: 'Me prestaron' },
        ]}
        value={direction}
        onChange={setDirection}
      />
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Field
        label={direction === 'le_preste' ? '¿A quién?' : '¿Quién?'}
        placeholder="Nombre"
        value={person}
        onChangeText={setPerson}
        maxLength={60}
        autoCapitalize="words"
      />
      <MoneyInput label="Monto" value={amount} onChange={setAmount} />
      <T variant="label">Fecha</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {dateOptions.map((d) => (
          <OptionPill
            key={d.offset}
            label={d.offset === 0 ? 'Hoy' : d.offset === 1 ? 'Ayer' : formatShortDate(d.date)}
            selected={dayOffset === d.offset}
            onPress={() => setDayOffset(d.offset)}
          />
        ))}
      </Row>
      <T variant="label">{direction === 'le_preste' ? '¿Cuándo te paga?' : '¿Cuándo pagas?'}</T>
      <Row style={{ flexWrap: 'wrap' }}>
        {DUE.map((o) => (
          <OptionPill
            key={o.value}
            label={o.label}
            selected={due === o.value}
            onPress={() => setDue(o.value)}
          />
        ))}
      </Row>
      {due === 'otra' ? (
        <Field
          label="Fecha de pago"
          placeholder="dd/mm/aaaa"
          value={dueText}
          onChangeText={setDueText}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
      ) : null}
      {dueDate ? <T variant="caption">Te avisamos el {formatShortDate(dueDate)}.</T> : null}
      <Field
        label="Nota"
        placeholder="Opcional"
        value={note}
        onChangeText={setNote}
        maxLength={200}
      />
      <T variant="caption">
        {direction === 'le_preste'
          ? 'Sale de tu cuenta y queda en "Te deben". No cuenta como gasto.'
          : 'Entra a tu cuenta y queda en "Debes". No cuenta como ingreso.'}
      </T>
      <Button title="Guardar" onPress={save} loading={busy} />
    </Screen>
  );
}
