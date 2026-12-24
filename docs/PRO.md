# STABL Pro

## Cómo funciona hoy (sin cobro real)

| Pieza | Archivo |
| --- | --- |
| Límites del plan gratis, funciones Pro y precios (el único lugar con números) | `src/lib/planConfig.ts` |
| `usePlan()` → `"free"` o `"pro"`, `useHasFeature()`, `PlanProvider` | `src/lib/plan.ts` |
| ¿Dónde corre la app? (desarrollo / preview / producción) | `src/lib/appChannel.ts` |
| Tarjeta "función bloqueada" con botón "Conocer Pro" | `src/components/ProLocked.tsx` (`ProLocked`, `ProGate`) |
| Pantalla de planes (Gratis vs Pro, $59/mes, $499/año, 14 días de prueba) | `src/app/(app)/pro.tsx` |
| Interruptor "Simular Pro" | Ajustes (`src/app/(app)/ajustes.tsx`) |

- **"Simular Pro"** solo aparece en desarrollo (`npx expo start`) y en la rama `preview` de EAS Update.
  `npm run publicar` pone `STABL_PUBLICAR=1` y `app.config.js` escribe `extra.stablCanal = "preview"`.
  En una build de tiendas el interruptor no existe y el plan siempre es `"free"` hasta conectar RevenueCat.
- Cambiar un límite = cambiar un número en `FREE_LIMITS` (por ejemplo `maxActiveGoals: 1`).
- El botón de suscribirse dice **"Próximamente"** y no hace nada.

## Conectar RevenueCat después

Solo cambia la **fuente del plan**. Las pantallas no se tocan.

1. Crear cuenta de Apple Developer y de RevenueCat.
2. En App Store Connect crear la suscripción (grupo "STABL Pro") con dos productos:
   `stabl_pro_mensual` ($59 MXN) y `stabl_pro_anual` ($499 MXN), ambos con prueba gratis de 14 días.
3. En RevenueCat: proyecto STABL, app iOS (`mx.stabl.app`), un *entitlement* `pro` con los dos
   productos y una *offering* `default`.
4. Instalar el SDK: `npx expo install react-native-purchases`.
   ⚠️ Tiene código nativo: **ya no funciona en Expo Go**. Hace falta una development build
   (`npx eas-cli@latest build --profile development`) y, para publicar, builds de tienda.
5. Guardar la llave pública de RevenueCat para iOS en EAS como `EXPO_PUBLIC_REVENUECAT_IOS_KEY`
   (`npx eas-cli@latest env:create`). Es pública por diseño; nunca pongas la llave secreta en la app.
6. En `src/lib/plan.ts` reemplazar **solo** `usePlanSource`:
   - `Purchases.configure({ apiKey, appUserID: userId })` al iniciar sesión (el id de Supabase).
   - `Purchases.getCustomerInfo()` y `Purchases.addCustomerInfoUpdateListener(...)`.
   - `plan = customerInfo.entitlements.active.pro ? 'pro' : 'free'`.
   - Mantener "Simular Pro" solo para `appChannel !== 'production'` si se quiere seguir probando.
7. En `src/app/(app)/pro.tsx` cambiar el botón "Próximamente" por
   `Purchases.getOfferings()` → `Purchases.purchasePackage(paquete)` y agregar
   "Restaurar compras" (`Purchases.restorePurchases()`, lo exige Apple).
8. Agregar enlaces a Términos y Aviso de privacidad en la pantalla de planes (requisito de Apple).
9. (Opcional) Webhook de RevenueCat → Edge Function de Supabase que guarde `plan` en `profiles`
   para validar en el servidor. Hoy las funciones Pro solo se bloquean en la app.

### Qué falta para cobrar

- Cuentas (Apple Developer, RevenueCat) y productos en App Store Connect.
- Development build (RevenueCat no corre en Expo Go).
- Textos legales (términos, privacidad) y "Restaurar compras".
- Decidir si los datos Pro (tarjetas, gastos anuales…) se conservan al cancelar. Hoy se conservan:
  la app solo deja de mostrarlos.
