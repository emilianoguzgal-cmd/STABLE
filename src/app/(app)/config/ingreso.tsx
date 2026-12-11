import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { LoadState } from '@/components/LoadState';
import { DayPicker } from '@/components/DayPicker';
import { MoneyInput } from '@/components/MoneyInput';
import { Banner, Button, Card, OptionPill, Row, Screen, T } from '@/components/ui';
import type { Profile } from '@/features/data/mappers';
import { updateIncomeAndPeriod } from '@/features/data/profileMutations';
import { useProfile } from '@/features/data/queries';
import type { Cents } from '@/lib/money';
import { spacing } from '@/theme';

export default function IngresoScreen() {
  const profile = useProfile();
  if (!profile.data) return <LoadState />;
  return <Form key={profile.data.updated_at} profile={profile.data} />;
}

function Form({ profile }: { profile: Profile }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [incomeType, setIncomeType] = useState(profile.income_type);
  const [amount, setAmount] = useState<Cents | null>(profile.income_amount);
  const [periodType, setPeriodType] = useState(profile.period_type);
  const [day1, setDay1] = useState(profile.period_start_day1);
  const [day2, setDay2] = useState(profile.period_start_day2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noun = periodType === 'quincenal' ? 'quincena' : 'mes';

  const save = async () => {
    if (amount === null || (incomeType === 'fijo' && amount <= 0)) {
      setError('Escribe el monto de tu ingreso.');
      return;
    }
    if (periodType === 'quincenal' && day1 === day2) {
      setError('Elige dos días distintos.');
      return;
    }
    setBusy(true);
    try {
      await updateIncomeAndPeriod({
        profile,
        incomeType,
        incomeAmount: amount,
        period:
          periodType === 'mensual'
            ? { type: 'mensual', startDay: day1 }
            : { type: 'quincenal', startDay1: day1, startDay2: day2 },
      });
      await qc.invalidateQueries();
      router.back();
    } catch {
      setError('No pudimos guardar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
      <Card style={{ gap: spacing.md }}>
        <T variant="label">Tipo de ingreso</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <OptionPill
            label="Fijo"
            selected={incomeType === 'fijo'}
            onPress={() => setIncomeType('fijo')}
          />
          <OptionPill
            label="Variable"
            selected={incomeType === 'variable'}
            onPress={() => setIncomeType('variable')}
          />
        </Row>
        <MoneyInput
          label={
            incomeType === 'fijo'
              ? `Cuánto recibes cada ${noun}`
              : `Ingreso mínimo estimado por ${noun}`
          }
          value={amount}
          onChange={setAmount}
        />
        <T variant="caption">
          {incomeType === 'fijo'
            ? 'Se suma solo al inicio de cada periodo. Los bonos y extras se registran aparte.'
            : 'Usamos este mínimo para calcular. Lo que registres como pago real lo reemplaza cuando es mayor.'}
        </T>
      </Card>
      <Card style={{ gap: spacing.md }}>
        <T variant="label">Periodo</T>
        <Row>
          <OptionPill
            label="Quincenal"
            selected={periodType === 'quincenal'}
            onPress={() => {
              setPeriodType('quincenal');
              if (day1 === day2) setDay2(16);
            }}
          />
          <OptionPill
            label="Mensual"
            selected={periodType === 'mensual'}
            onPress={() => setPeriodType('mensual')}
          />
        </Row>
        {periodType === 'mensual' ? (
          <DayPicker label="Día de inicio" value={day1} onChange={setDay1} />
        ) : (
          <>
            <DayPicker label="Inicio de la primera quincena" value={day1} onChange={setDay1} />
            <DayPicker label="Inicio de la segunda quincena" value={day2} onChange={setDay2} />
          </>
        )}
        <T variant="caption">Si el día no existe en el mes, usamos el último día.</T>
      </Card>
      <Card style={{ gap: 4 }}>
        <T variant="label">Moneda</T>
        <T>MXN · Peso mexicano</T>
        <T variant="caption">Por ahora STABL funciona solo en pesos.</T>
      </Card>
      <Button title="Guardar" onPress={save} loading={busy} />
    </Screen>
  );
}
