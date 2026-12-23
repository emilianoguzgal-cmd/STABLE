# Avance del MVP

| Fase | Estado |
| --- | --- |
| 1. Setup | ✅ |
| 2. Base de datos | ✅ |
| 3. Motor financiero (108 pruebas) | ✅ |
| 4. Auth y rutas protegidas | ✅ |
| 5. Onboarding (5 pasos) | ✅ |
| 6. Plantillas, grupos, categorías y suscripciones | ✅ |
| 7. Periodos y cierre idempotente | ✅ |
| 8. Inicio y ajuste de saldo | ✅ |
| 9. Registro rápido | ✅ |
| 10. Metas | ✅ |
| 11. Historial con insights | ✅ |
| 12. Seguridad y cuenta | ✅ |
| 13. Notificaciones, revisión semanal y celebraciones | ✅ |
| 14. Analítica (PostHog) | ✅ |

## Bloqueos (más de 3 intentos)

_Ninguno por ahora._

# Funciones Pro

| Sección | Estado |
| --- | --- |
| 1. Sistema de planes | ✅ |
| 2. Login con Google | ✅ código listo · falta configurar Google Cloud y Supabase (tú) |
| 3. Tarjetas de crédito y MSI (31 pruebas del motor + 3 de integración) | ✅ |
| 4. ¿Me alcanza? y proyección (16 pruebas) | ✅ |
| 5. Gastos anuales y aguinaldo/PTU (16 pruebas + 3 de integración) | ✅ |
| 6. Metas ilimitadas y análisis (10 pruebas) | ✅ |
| 7. Multimoneda (9 pruebas + 3 de integración) | ✅ código listo · falta el token de Banxico y programar la función (tú) |
| 8. Exportar y personalización (15 pruebas) | ✅ |

## Lo que tienes que hacer tú

### Subir las migraciones a Supabase (antes de probar lo Pro)

Las funciones Pro usan tablas nuevas. Desde el Codespace no hay sesión de Supabase, así que no las pude subir.
Lo gratis sigue funcionando sin ellas; lo Pro marcará error hasta que las subas.

```bash
npx supabase login          # abre el navegador; inicia sesión con tu cuenta de Supabase
npx supabase db push        # sube las migraciones nuevas al proyecto STABL
```

### Login con Google

Sigue [docs/GOOGLE_LOGIN.md](GOOGLE_LOGIN.md): crear el cliente OAuth en Google Cloud, pegar Client ID y Secret en
Supabase → Authentication → Providers → Google, y agregar `exp://**` y `stabl://**` en Redirect URLs.
El botón aparece solo cuando Google ya está activado.

### Tipo de cambio de Banxico (multimoneda)

Sigue [docs/MULTIMONEDA.md](MULTIMONEDA.md). En corto:

1. Saca tu token gratis en https://www.banxico.org.mx/SieAPIRest/service/v1/token (correo + captcha).
2. Guárdalo en Supabase → Edge Functions → Secrets como `BANXICO_TOKEN` (o `npx supabase secrets set BANXICO_TOKEN=<token>` en tu terminal). Nunca en la app ni en el chat.
3. `npx supabase functions deploy banxico-fx`
4. Supabase → Integrations → Cron → nuevo job diario `0 19 * * 1-5` que llame a la Edge Function `banxico-fx`.

Mientras no lo hagas, capturar en USD/EUR funciona escribiendo el tipo de cambio a mano.
