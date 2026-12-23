// app.json es la configuración real y NO lleva "runtimeVersion".
// EAS Update exige una y, si falta, escribe la de la app ("1.0.0") en app.json.
// Para Expo Go usamos la del SDK (exposdk:58.0.0), solo al publicar (npm run publicar).
// Al publicar también se marca el canal "preview" (en Expo Go `Updates.channel` es null):
// con eso aparece el interruptor "Simular Pro" en Ajustes (src/lib/appChannel.ts).
module.exports = ({ config }) =>
  process.env.STABL_PUBLICAR === '1'
    ? {
        ...config,
        runtimeVersion: { policy: 'sdkVersion' },
        extra: { ...config.extra, stablCanal: 'preview' },
      }
    : config;
