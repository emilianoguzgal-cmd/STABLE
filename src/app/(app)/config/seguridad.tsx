import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Switch } from 'react-native';

import { Banner, Button, Card, Field, OptionPill, Row, Screen, T } from '@/components/ui';
import {
  biometricAvailable,
  getLockMode,
  hasPin,
  isBiometricEnabled,
  isValidPin,
  LOCK_MODE_LABELS,
  removePin,
  setBiometricEnabled,
  setLockMode,
  setPin,
  verifyPin,
  type LockMode,
} from '@/features/security/pin';
import { spacing, useTheme } from '@/theme';

const MODES: LockMode[] = ['inmediato', '1min', '5min', 'desactivado'];

export default function SeguridadScreen() {
  const { colors } = useTheme();
  const security = useQuery({
    queryKey: ['security'],
    queryFn: async () => {
      const [pinSet, bioAvail, bio, mode] = await Promise.all([
        hasPin(),
        biometricAvailable(),
        isBiometricEnabled(),
        getLockMode(),
      ]);
      return { pinSet, bioAvail, bio, mode };
    },
  });
  const pinSet = security.data?.pinSet ?? false;
  const bioAvail = security.data?.bioAvail ?? false;
  const bio = security.data?.bio ?? false;
  const mode: LockMode = security.data?.mode ?? 'desactivado';
  const load = () => security.refetch();
  const setBio = (_: boolean) => load();
  const setModeState = (_: LockMode) => load();
  const [step, setStep] = useState<'idle' | 'actual' | 'nuevo'>('idle');
  const [current, setCurrent] = useState('');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [msg, setMsg] = useState<{ tone: 'warning' | 'positive'; text: string } | null>(null);

  const digits = (t: string) => t.replace(/\D/g, '').slice(0, 6);

  const checkCurrent = async () => {
    if (await verifyPin(current)) {
      setStep('nuevo');
      setMsg(null);
    } else {
      setMsg({ tone: 'warning', text: 'Ese no es tu PIN actual.' });
    }
    setCurrent('');
  };

  const saveNew = async () => {
    if (!isValidPin(pin1))
      return setMsg({ tone: 'warning', text: 'El PIN debe tener de 4 a 6 números.' });
    if (pin1 !== pin2) return setMsg({ tone: 'warning', text: 'Los PIN no coinciden.' });
    await setPin(pin1);
    setPin1('');
    setPin2('');
    setStep('idle');
    setMsg({ tone: 'positive', text: 'PIN guardado.' });
    await load();
  };

  const quitPin = async () => {
    if (!(await verifyPin(current))) {
      setMsg({ tone: 'warning', text: 'Escribe tu PIN actual para quitarlo.' });
      return;
    }
    await removePin();
    setCurrent('');
    setMsg({ tone: 'positive', text: 'Quitamos el PIN.' });
    await load();
  };

  return (
    <Screen edges={[]}>
      {msg ? (
        <Banner
          tone={msg.tone}
          icon={msg.tone === 'warning' ? 'alert-circle' : 'checkmark-circle'}
          title={msg.text}
        />
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <T variant="subtitle">PIN</T>
        <T variant="caption">{pinSet ? 'Tienes un PIN activo.' : 'Aún no tienes PIN.'}</T>
        {step === 'idle' ? (
          <Button
            title={pinSet ? 'Cambiar PIN' : 'Crear PIN'}
            variant="secondary"
            onPress={() => {
              setMsg(null);
              setStep(pinSet ? 'actual' : 'nuevo');
            }}
          />
        ) : null}
        {step === 'actual' ? (
          <>
            <Field
              label="PIN actual"
              value={current}
              onChangeText={(t) => setCurrent(digits(t))}
              keyboardType="number-pad"
              secureTextEntry
              autoFocus
            />
            <Button title="Continuar" onPress={checkCurrent} />
          </>
        ) : null}
        {step === 'nuevo' ? (
          <>
            <Field
              label="PIN nuevo (4 a 6 números)"
              value={pin1}
              onChangeText={(t) => setPin1(digits(t))}
              keyboardType="number-pad"
              secureTextEntry
            />
            <Field
              label="Repite el PIN nuevo"
              value={pin2}
              onChangeText={(t) => setPin2(digits(t))}
              keyboardType="number-pad"
              secureTextEntry
            />
            <Button title="Guardar PIN" onPress={saveNew} />
          </>
        ) : null}
      </Card>

      {pinSet ? (
        <>
          {bioAvail ? (
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }}>Desbloquear con huella o rostro</T>
                <Switch
                  value={bio}
                  onValueChange={async (v) => {
                    await setBiometricEnabled(v);
                    setBio(v);
                  }}
                  trackColor={{ true: colors.link, false: colors.inputBorder }}
                />
              </Row>
            </Card>
          ) : null}
          <Card style={{ gap: spacing.md }}>
            <T variant="subtitle">Bloqueo automático</T>
            <T variant="caption">Cuánto tiempo fuera de la app antes de pedir el PIN.</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {MODES.map((m) => (
                <OptionPill
                  key={m}
                  label={LOCK_MODE_LABELS[m]}
                  selected={mode === m}
                  onPress={async () => {
                    await setLockMode(m);
                    setModeState(m);
                  }}
                />
              ))}
            </Row>
          </Card>
          <Card style={{ gap: spacing.md }}>
            <T variant="subtitle">Quitar PIN</T>
            <Field
              label="PIN actual"
              value={current}
              onChangeText={(t) => setCurrent(digits(t))}
              keyboardType="number-pad"
              secureTextEntry
            />
            <Button title="Quitar PIN" variant="danger" onPress={quitPin} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
