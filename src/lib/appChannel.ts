import Constants from 'expo-constants';

/**
 * Dónde corre la app:
 * - development: `npx expo start` (__DEV__).
 * - preview: actualización publicada con `npm run publicar` (rama "preview"; app.config.js
 *   escribe `extra.stablCanal` al publicar, porque en Expo Go `Updates.channel` siempre es null).
 * - production: cualquier otro caso (tiendas).
 */
export type AppChannel = 'development' | 'preview' | 'production';

function readChannel(): AppChannel {
  if (__DEV__) return 'development';
  const extra: unknown = Constants.expoConfig?.extra;
  if (extra && typeof extra === 'object' && 'stablCanal' in extra && extra.stablCanal === 'preview')
    return 'preview';
  return 'production';
}

export const appChannel: AppChannel = readChannel();

/** "Simular Pro" solo existe en desarrollo y en la rama preview. */
export const canSimulatePro = appChannel !== 'production';
