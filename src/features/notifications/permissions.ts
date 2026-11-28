import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

const ENABLED_KEY = 'stabl.notifications.enabled';
const ASKED_KEY = 'stabl.notifications.asked';

export async function areNotificationsEnabled(): Promise<boolean> {
  const v = await AsyncStorage.getItem(ENABLED_KEY);
  if (v === '0') return false;
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted;
  } catch {
    return false;
  }
}

export async function setNotificationsEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(ENABLED_KEY, enabled ? '1' : '0');
}

/**
 * Pide el permiso de notificaciones (solo una vez). Se llama cuando el usuario
 * crea su primer gasto fijo, nunca al abrir la app.
 */
export async function askNotificationPermissionOnce(): Promise<boolean> {
  try {
    if ((await AsyncStorage.getItem(ASKED_KEY)) === '1') {
      return (await Notifications.getPermissionsAsync()).granted;
    }
    await AsyncStorage.setItem(ASKED_KEY, '1');
    return await requestNotificationPermission();
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Recordatorios',
        importance: AndroidImportance.DEFAULT,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const res = await Notifications.requestPermissionsAsync();
    await setNotificationsEnabled(res.granted);
    return res.granted;
  } catch {
    return false;
  }
}
