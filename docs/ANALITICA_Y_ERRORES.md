# Analítica (PostHog) y reportes de fallas (Sentry)

Las dos herramientas son opcionales. Sin llave o DSN la app funciona igual y no manda nada.

## Dónde van las llaves

En **dos lugares** y con el mismo valor:

1. **El archivo `.env`** en la raíz del proyecto. De aquí salen las actualizaciones que se publican con `npm run publicar`:
   ```
   EXPO_PUBLIC_POSTHOG_KEY=phc_...
   EXPO_PUBLIC_SENTRY_DSN=https://...@o....ingest.us.sentry.io/...
   ```
   `.env` no se sube a git.
2. **expo.dev**: proyecto STABL → *Environment variables* → *Add variable*. Para cada llave:
   - Nombre: el mismo que en `.env`.
   - Entorno: **preview**.
   - Visibilidad: *Plain text*.
   Esto deja las llaves listas para cuando se haga una build con EAS.

Después, publica una actualización (`npm run publicar`) y cierra y abre la app en Expo Go dos veces para que baje.

Las dos llaves son públicas por diseño: solo permiten **mandar** datos, no leerlos. Aun así no van en el código.

## PostHog (ya estaba programado)

**Crear la llave**:
1. Entra a posthog.com y crea una cuenta gratis. Elige la región **US** o **EU**.
2. *Project settings* → *Project API key*: empieza con `phc_`.
3. Si elegiste EU, agrega también `EXPO_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com`.

**Qué se manda**: solo los eventos de esta tabla, sin montos, nombres, correos, notas ni texto buscado. Además, un filtro en `src/lib/analytics.ts` borra cualquier propiedad que se llame como monto o dato personal. Los eventos son anónimos por teléfono: no se identifica al usuario.

| Evento | Cuándo | Propiedades |
| --- | --- | --- |
| `offline_sync` | Se subieron cambios hechos sin internet | `sent`, `rejected` (conteos) |
| `search_used` | Buscó o filtró en Historial (1 evento al dejar de escribir) | qué filtros usó (sí/no) y cuántos |
| `budget_alert` | Un gasto llevó un presupuesto al 80% o 100% | `level` (80/100), `via` |
| `loan_created` | Préstamo nuevo | `direction` (le presté / me prestaron), `with_due_date` |
| `group_created` | Grupo nuevo | `groups` (cuántos grupos activos tiene) |
| `guide_completed` | Terminó una guía (no cuenta si la salta) | `guide` (pantalla) |
| `pro_guide_completed` | Llegó a Listo en la guía de Pro | `steps` |

También siguen los eventos anteriores: `onboarding_completed`, `expense_added`, `payment_marked_paid`, `goal_contribution`, `period_closed`, `weekly_review_opened` y `card_statement_paid`.

## Sentry (nuevo)

**Crear la cuenta y el DSN**:
1. Entra a sentry.io → *Get started* → plan **Developer** (gratis, 5 mil errores al mes).
2. Crea un proyecto con la plataforma **React Native**. Nómbralo `stabl`; la alerta puede quedarse en "Alert me on every new issue".
3. Salta el asistente (*Skip onboarding*). No hace falta correr `npx sentry wizard`: el código ya está listo.
4. *Settings* → *Projects* → stabl → *Client Keys (DSN)* → copia el DSN (`https://...ingest...sentry.io/...`).
5. Pégalo en `.env` y en expo.dev, como se explica arriba.

**Qué hace**:
- Avisa cuando la app truena: errores de JavaScript y pantallas que fallan al dibujarse. En ese caso el usuario ve "Algo salió mal · Reintentar".
- En **Expo Go** funciona en modo JavaScript. Las fallas nativas (de iOS) solo se verán cuando haya una build propia.
- No sube mapas de código (*source maps*). En los reportes las líneas se verán del código empaquetado. Para eso haría falta el plugin de Sentry y un token, que queda fuera de este paquete.

**Qué NO manda** (`src/lib/errorScrub.ts`, con pruebas):
- Ni usuario, ni IP, ni datos extra, ni cookies (`sendDefaultPii: false`).
- Tacha montos ("$3,423" → "[monto]"), cifras largas y correos en los mensajes de error.
- No manda los mensajes de consola ni los parámetros de navegación (podrían traer nombres o montos).
- Sin capturas de pantalla, sin grabación y sin medición de rendimiento.

**Probar que llega**: con el DSN puesto, la manera más fácil es forzar un error en una build de desarrollo. Con Expo Go, revisa en sentry.io → *Issues* después de que la app muestre "Algo salió mal".
