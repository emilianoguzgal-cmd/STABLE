import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Field, OptionPill, Row, T } from '@/components/ui';
import { useMoneyText } from '@/features/privacy';
import {
  formatShortDate,
  parseRate,
  rateInput,
  toMxn,
  type Currency,
  type ForeignCurrency,
} from '@/lib/finance';
import type { Cents } from '@/lib/money';
import { useHasFeature } from '@/lib/plan';

import type { TxFx } from '../data/txMutations';
import { useLatestRates } from './data';

/**
 * Captura en otra moneda (Pro). El monto que escribe el usuario está en la moneda elegida;
 * `mxn()` lo convierte con el tipo de cambio (el de Banxico del día o el que escriba).
 */
export function useFxCapture() {
  const latest = useLatestRates();
  const [currency, setCurrencyState] = useState<Currency>('MXN');
  const [rateText, setRateText] = useState<string | null>(null);
  const foreign: ForeignCurrency | null = currency === 'MXN' ? null : currency;
  const suggested = foreign ? latest.data?.[foreign] : undefined;
  const text = rateText ?? (suggested ? rateInput(suggested.rateMicro) : '');
  const rateMicro = foreign ? parseRate(text) : null;

  return {
    currency,
    foreign,
    suggested,
    rateText: text,
    rateMicro,
    setCurrency: (c: Currency) => {
      setCurrencyState(c);
      setRateText(null);
    },
    setRateText,
    /** Vuelve al tipo de cambio sugerido (después de guardar) */
    resetRate: () => setRateText(null),
    /** Monto en pesos; null si falta el tipo de cambio */
    mxn: (amount: Cents | null): Cents | null => {
      if (amount === null) return null;
      if (!foreign) return amount;
      return rateMicro ? toMxn(amount, rateMicro) : null;
    },
    fx: (amount: Cents): TxFx | null =>
      foreign && rateMicro ? { currency: foreign, originalAmount: amount, rateMicro } : null,
  };
}

export type FxCapture = ReturnType<typeof useFxCapture>;

/** Selector MXN / USD / EUR + tipo de cambio editable + equivalente en pesos. */
export function CurrencyPicker({ fx, amount }: { fx: FxCapture; amount: Cents | null }) {
  const router = useRouter();
  const money = useMoneyText();
  const isPro = useHasFeature('multimoneda');
  const options: Currency[] = ['MXN', 'USD', 'EUR'];
  const mxn = fx.mxn(amount);

  return (
    <>
      <Row style={{ flexWrap: 'wrap' }}>
        {options.map((c) => (
          <OptionPill
            key={c}
            label={c}
            icon={c !== 'MXN' && !isPro ? 'lock-closed' : undefined}
            selected={fx.currency === c}
            onPress={() =>
              c !== 'MXN' && !isPro
                ? router.push({ pathname: '/pro', params: { de: 'multimoneda' } })
                : fx.setCurrency(c)
            }
          />
        ))}
      </Row>
      {fx.foreign ? (
        <>
          <Field
            label={`Tipo de cambio (pesos por ${fx.foreign === 'USD' ? 'dólar' : 'euro'})`}
            value={fx.rateText}
            onChangeText={fx.setRateText}
            keyboardType="decimal-pad"
            placeholder="17.50"
            maxLength={10}
            error={fx.rateText !== '' && !fx.rateMicro ? 'Revisa el tipo de cambio' : undefined}
            hint={
              fx.suggested
                ? `Banxico del ${formatShortDate(fx.suggested.date)}. Cámbialo si tu banco te cobró otro.`
                : 'Escribe el que te cobró tu banco.'
            }
          />
          {amount !== null && amount > 0 && mxn !== null ? (
            <T variant="caption">Son {money(mxn)} en pesos</T>
          ) : null}
        </>
      ) : null}
    </>
  );
}
