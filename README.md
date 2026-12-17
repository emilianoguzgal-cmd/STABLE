# STABL — Tranquilidad financiera

App móvil de finanzas personales para México: te dice cuánto puedes gastar hasta tu siguiente quincena sin quedarte corto.

**Stack:** React Native + Expo SDK 58 (Expo Router) · TypeScript estricto · Supabase (Postgres + Auth + RLS) · TanStack Query · react-hook-form + zod · date-fns(-tz) · Jest · PostHog.

## Requisitos

- Node 20+ y npm
- Docker (para Supabase local)
- Expo Go (SDK 58) en tu celular

## Arrancar

```bash
npm install
npx supabase start          # levanta Postgres/Auth local, aplica migraciones y seed
npx supabase status         # copia API_URL y PUBLISHABLE_KEY
cp .env.example .env        # y llena EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_LOCAL_ANON_KEY
npx expo start
```

En `.env` la URL debe ser alcanzable **desde el celular** (no `127.0.0.1`):

- **Misma red Wi-Fi:** `http://<IP-de-tu-compu>:54321` y `npx expo start` (escanea el QR con Expo Go).
- **GitHub Codespaces:** el celular no ve el contenedor. Haz público el puerto de Supabase y usa túnel:

  ```bash
  gh codespace ports visibility 54321:public -c $CODESPACE_NAME
  # .env → EXPO_PUBLIC_SUPABASE_URL=https://$CODESPACE_NAME-54321.app.github.dev
  npx expo start --tunnel
  ```

  ⚠️ Con el puerto público, cualquiera con la URL puede intentar entrar con el usuario de prueba. Ciérralo al terminar (`gh codespace ports visibility 54321:private -c $CODESPACE_NAME`).

**Usuario de prueba (seed):** `prueba@stabl.mx` / `stabl1234` (quincenal, con un mes típico de datos).

## Publicar para Expo Go (EAS Update)

La app publicada usa el proyecto de Supabase en la nube y no depende del Codespace.

```bash
npm run publicar -- -m "Qué cambió"     # publica en la rama preview de @stabl/stabl
npx supabase db push --remote           # antes de publicar, solo si hay migraciones nuevas
```

- `app.json` no lleva `runtimeVersion`. `app.config.js` usa la del SDK (`exposdk:…`) solo al publicar; con `eas update` directo, EAS escribiría otra en `app.json`.
- Las variables `EXPO_PUBLIC_SUPABASE_*` viven en EAS (`npx eas-cli@latest env:list --environment preview`). Nunca uses la llave `service_role` / `sb_secret_`.

## Scripts

| Comando                    | Qué hace                                                                     |
| -------------------------- | ---------------------------------------------------------------------------- |
| `npm run typecheck`        | TypeScript estricto                                                          |
| `npm run lint`             | ESLint + Prettier (0 warnings)                                               |
| `npm test`                 | Pruebas unitarias (motor financiero, dinero, CSV, PIN, analítica)            |
| `npm run test:integration` | Pruebas contra Supabase local (idempotencia de periodos, cierre, plantillas) |
| `npm run check`            | typecheck + lint + test                                                      |
| `npm run db:reset`         | Reinicia la base local con migraciones y seed                                |
| `npm run db:types`         | Regenera `src/lib/supabase/database.types.ts`                                |

## Estructura

```
src/
  app/                 rutas (Expo Router): (auth), onboarding, (app)/(tabs), config/*, cierre, meta/*, …
  lib/money.ts         dinero en centavos enteros (nunca float)
  lib/finance/         motor financiero: funciones puras con pruebas (periodos, vencimientos, fórmulas…)
  features/            datos (Supabase + React Query), cierre, metas, seguridad, notificaciones, cuenta
  components/          UI
supabase/migrations    esquema, RLS, triggers
supabase/seed.sql      usuario de prueba y mes típico
docs/DECISIONES.md     decisiones tomadas
docs/PROGRESS.md       avance por fase
```

Las pantallas no calculan dinero: todo pasa por `src/lib/finance/`.
