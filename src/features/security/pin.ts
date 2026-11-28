import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

/**
 * PIN y biometría. Todo se guarda solo en el dispositivo (SecureStore).
 * El PIN se guarda como hash SHA-256 con sal aleatoria, nunca en texto plano.
 */
const PIN_HASH = 'stabl.pin.hash';
const PIN_SALT = 'stabl.pin.salt';
const PIN_LEN = 'stabl.pin.len';
const BIOMETRIC = 'stabl.biometric';
const LOCK_MODE = 'stabl.lockMode';

export type LockMode = 'inmediato' | '1min' | '5min' | 'desactivado';

export const LOCK_MODE_LABELS: Record<LockMode, string> = {
  inmediato: 'Inmediato',
  '1min': '1 minuto',
  '5min': '5 minutos',
  desactivado: 'Desactivado',
};

export const LOCK_MODE_MS: Record<LockMode, number | null> = {
  inmediato: 0,
  '1min': 60_000,
  '5min': 300_000,
  desactivado: null,
};

export const isValidPin = (pin: string) => /^\d{4,6}$/.test(pin);

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export async function hasPin(): Promise<boolean> {
  return (await SecureStore.getItemAsync(PIN_HASH)) !== null;
}

export async function setPin(pin: string): Promise<void> {
  if (!isValidPin(pin)) throw new Error('El PIN debe tener de 4 a 6 números');
  const salt = Crypto.randomUUID();
  await SecureStore.setItemAsync(PIN_SALT, salt);
  await SecureStore.setItemAsync(PIN_HASH, await hashPin(pin, salt));
  await SecureStore.setItemAsync(PIN_LEN, String(pin.length));
  if ((await getLockMode()) === 'desactivado') await setLockMode('inmediato');
}

export async function getPinLength(): Promise<number> {
  const v = Number(await SecureStore.getItemAsync(PIN_LEN));
  return v >= 4 && v <= 6 ? v : 4;
}

export async function removePin(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(PIN_HASH),
    SecureStore.deleteItemAsync(PIN_SALT),
    SecureStore.deleteItemAsync(PIN_LEN),
    SecureStore.deleteItemAsync(BIOMETRIC),
  ]);
  await setLockMode('desactivado');
}

export async function verifyPin(pin: string): Promise<boolean> {
  const [hash, salt] = await Promise.all([
    SecureStore.getItemAsync(PIN_HASH),
    SecureStore.getItemAsync(PIN_SALT),
  ]);
  if (!hash || !salt) return false;
  return (await hashPin(pin, salt)) === hash;
}

export async function clearSecurity(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(PIN_HASH),
    SecureStore.deleteItemAsync(PIN_SALT),
    SecureStore.deleteItemAsync(PIN_LEN),
    SecureStore.deleteItemAsync(BIOMETRIC),
    SecureStore.deleteItemAsync(LOCK_MODE),
  ]);
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    const [hw, enrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);
    return hw && enrolled;
  } catch {
    return false;
  }
}

export async function isBiometricEnabled(): Promise<boolean> {
  return (await SecureStore.getItemAsync(BIOMETRIC)) === '1';
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC, '1');
    if ((await getLockMode()) === 'desactivado') await setLockMode('inmediato');
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC);
  }
}

export async function authenticateBiometric(): Promise<boolean> {
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Desbloquea STABL',
      cancelLabel: 'Usar PIN',
      disableDeviceFallback: true,
    });
    return res.success;
  } catch {
    return false;
  }
}

export async function getLockMode(): Promise<LockMode> {
  const v = await SecureStore.getItemAsync(LOCK_MODE);
  if (v === 'inmediato' || v === '1min' || v === '5min' || v === 'desactivado') return v;
  return 'desactivado';
}

export async function setLockMode(mode: LockMode): Promise<void> {
  await SecureStore.setItemAsync(LOCK_MODE, mode);
}

/** ¿Hay alguna protección configurada? */
export async function isLockConfigured(): Promise<boolean> {
  const [pin, bio] = await Promise.all([hasPin(), isBiometricEnabled()]);
  return pin || bio;
}
