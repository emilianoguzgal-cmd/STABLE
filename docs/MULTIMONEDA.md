# Multimoneda (Pro) y tipo de cambio de Banxico

La moneda base es **MXN**. Un gasto o ingreso se puede capturar en **USD** o **EUR**: se guarda el monto original, la moneda y el tipo de cambio usado, y el monto en pesos (con el que se hacen todos los totales). El tipo de cambio se puede cambiar en ese momento o después en el detalle del movimiento (solo cambia ese movimiento; el historial nunca se recalcula).

El tipo de cambio sugerido es el **FIX del dólar** (serie `SF43718`) y el **euro** (serie `SF46410`) de la API SIE de Banxico. Lo trae una vez al día la Edge Function `banxico-fx` y lo guarda en la tabla `exchange_rates`. Si todavía no hay datos, la app pide escribir el tipo de cambio a mano: todo sigue funcionando.

## Lo que tienes que hacer tú (una sola vez)

### 1. Sacar el token de Banxico (gratis)

1. Abre https://www.banxico.org.mx/SieAPIRest/service/v1/token
2. Escribe tu correo, resuelve el captcha y acepta los términos.
3. Te muestra (y te manda por correo) un token largo de 64 caracteres. Guárdalo. **No lo pegues en el chat ni en el código.**

### 2. Guardarlo en los secretos de Supabase

Opción A, en el panel: Supabase → tu proyecto → **Edge Functions → Secrets** → *Add new secret*

- Name: `BANXICO_TOKEN`
- Value: el token

Opción B, desde la terminal del proyecto (después de `npx supabase login`):

```bash
npx supabase secrets set BANXICO_TOKEN=<tu token>
```

### 3. Subir la base y la función

```bash
npx supabase db push                       # crea las columnas y la tabla exchange_rates
npx supabase functions deploy banxico-fx   # sube la función
```

Pruébala una vez: Supabase → **Edge Functions → banxico-fx → Test** (o *Invoke*). Debe responder `{"ok":true,...}`. Si dice `Falta el secreto BANXICO_TOKEN`, revisa el paso 2.

### 4. Programarla diario

Supabase → **Integrations → Cron** → (actívalo si te lo pide) → **Create job**:

- Name: `tipo-de-cambio`
- Schedule: `0 19 * * 1-5` (13:00 de CDMX, lunes a viernes; Banxico publica el FIX alrededor de las 12:00)
- Type: **Supabase Edge Function** → `banxico-fx`, método POST

Listo: cada día hábil se guarda el FIX y la app lo sugiere al capturar en dólares o euros.

## Detalles técnicos

- `transactions.original_amount` (centavos de la moneda original), `currency` (`USD`/`EUR`), `fx_rate_micro` (pesos por unidad × 1,000,000, entero). Las tres van juntas o ninguna (constraint `moneda_completa`).
- `exchange_rates`: la app solo puede leer (RLS); escribe la función con la llave de servicio, que Supabase le da sola.
- La lectura de la respuesta de Banxico está en `supabase/functions/_shared/banxico.ts` y tiene pruebas en `src/lib/finance/__tests__/fx.test.ts`.
