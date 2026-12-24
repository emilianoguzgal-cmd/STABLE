import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { LoadState } from '@/components/LoadState';
import { Money } from '@/components/Money';
import { MoneyInput } from '@/components/MoneyInput';
import {
  Banner,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  T,
} from '@/components/ui';
import { useUserId } from '@/features/auth/AuthProvider';
import { useCurrentSummary } from '@/features/data/useSummary';
import { addLoanPayment, deleteLoan, deleteLoanPayment } from '@/features/loans/data';
import { useLoans } from '@/features/loans/hooks';
import { formatShortDate, loanBalance, loanStatus, paymentError } from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { fontSize, spacing, useTheme } from '@/theme';

function confirm(title: string, body: string, action: string, run: () => void) {
  if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${title}\n${body}`)) run();
    return;
  }
  Alert.alert(title, body, [
    { text: 'Cancelar', style: 'cancel' },
    { text: action, style: 'destructive', onPress: run },
  ]);
}

/** Un préstamo: cuánto falta, abonos y abonar. */
export default function Prestamo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const userId = useUserId();
  const cs = useCurrentSummary();
  const state = useLoans();
  const [amount, setAmount] = useState<Cents | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loan = state.loans.find((l) => l.id === id);
  if (state.loading || !cs.period) return <LoadState />;
  if (!loan) {
    return (
      <Screen>
        <T align="center">Este préstamo ya no existe.</T>
      </Screen>
    );
  }
  const period = cs.period;
  const lent = loan.direction === 'le_preste';
  const balance = loanBalance(loan, state.payments);
  const status = loanStatus(loan, state.payments, cs.today);
  const payments = state.payments
    .filter((p) => p.loanId === loan.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const pay = async (value: Cents | null) => {
    const err = paymentError(loan, state.payments, value);
    if (err || value === null) return setError(err);
    setBusy(true);
    setError(null);
    try {
      await addLoanPayment({
        userId,
        periodId: period.id,
        loanId: loan.id,
        amount: value,
        date: cs.today,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setAmount(null);
    } catch {
      setError('No pudimos guardar.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    confirm('¿Borrar préstamo?', 'Se quita con sus abonos.', 'Borrar', async () => {
      await deleteLoan(loan.id).catch(() => undefined);
      if (router.canGoBack()) router.back();
      else router.replace('/prestamos');
    });

  return (
    <Screen contentStyle={{ gap: spacing.lg }}>
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="subtitle" style={{ flexShrink: 1 }}>
            {loan.person}
          </T>
          {status === 'pagado' ? (
            <Chip label="Pagado" tone="positive" icon="checkmark" />
          ) : status === 'vencido' ? (
            <Chip label="Vencido" tone="danger" icon="alert-circle" />
          ) : null}
        </Row>
        <View style={{ gap: 2 }}>
          <T variant="label">{lent ? 'Te debe' : 'Le debes'}</T>
          <Money
            cents={balance}
            size={fontSize.xxl}
            weight="800"
            style={!lent && balance > 0 ? { color: colors.owed } : undefined}
          />
        </View>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <T color={colors.textMuted}>{lent ? 'Le prestaste' : 'Te prestó'}</T>
          <Money cents={loan.amount} />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <T color={colors.textMuted}>Fecha</T>
          <T>{formatShortDate(loan.date)}</T>
        </Row>
        {loan.dueDate ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <T color={colors.textMuted}>Fecha de pago</T>
            <T>{formatShortDate(loan.dueDate)}</T>
          </Row>
        ) : null}
        {loan.note ? <T variant="caption">{loan.note}</T> : null}
      </Card>

      {balance > 0 ? (
        <Card style={{ gap: spacing.md }}>
          <T style={{ fontWeight: '700' }}>{lent ? 'Registrar pago' : 'Abonar'}</T>
          {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
          <MoneyInput label="Monto" value={amount} onChange={setAmount} />
          <Button title="Guardar abono" onPress={() => pay(amount)} loading={busy} />
          <Button
            title={lent ? 'Me pagó todo' : 'Pagué todo'}
            variant="secondary"
            onPress={() => pay(balance)}
            disabled={busy}
          />
          <T variant="caption">
            {lent
              ? 'Regresa a tu cuenta. No cuenta como ingreso.'
              : 'Sale de tu cuenta. No cuenta como gasto.'}
          </T>
        </Card>
      ) : null}

      {payments.length > 0 ? (
        <>
          <SectionTitle>Abonos</SectionTitle>
          <Card style={{ paddingVertical: 0 }}>
            {payments.map((p, i) => (
              <View key={p.id}>
                {i > 0 ? <Divider /> : null}
                <ListItem
                  title={formatShortDate(p.date)}
                  right={
                    <Row gap={4}>
                      <Money cents={p.amount} />
                      <IconButton
                        icon="trash-outline"
                        label="Borrar abono"
                        color={colors.textMuted}
                        onPress={() =>
                          confirm('¿Borrar abono?', '', 'Borrar', () => {
                            deleteLoanPayment(p.id).catch(() => undefined);
                          })
                        }
                      />
                    </Row>
                  }
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <Button title="Borrar préstamo" icon="trash-outline" variant="ghost" onPress={remove} />
    </Screen>
  );
}
