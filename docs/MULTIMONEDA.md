# Multimoneda (Pro) y tipo de cambio de Banxico

La moneda base es **MXN**. Un gasto o ingreso se puede capturar en **USD** o **EUR**: se guarda el monto original, la moneda y el tipo de cambio usado, y el monto en pesos (con el que se hacen todos los totales). El tipo de cambio se puede cambiar en ese momento o después en el detalle del movimiento (solo cambia ese movimiento; el historial nunca se recalcula).

El tipo de cambio sugerido es el **FIX del dólar** (serie `SF43718`) y el **euro** (serie `SF46410`) de la API SIE de Banxico. Lo trae cada día hábil la Edge Function `banxico-fx` y lo guarda en la tabla `exchange_rates`. Si todavía no hay datos, la app pide escribir el tipo de cambio a mano: todo sigue funcionando.

## Estado (24/12/2026)

- El token `BANXICO_TOKEN` está en los secretos de Supabase.
- La función `banxico-fx` está en la nube y ya se probó con la API real. Guardó USD 19.851000 y EUR 21.223700 del 24/12/2026; el euro es igual al que publica Banxico.
- Series revisadas en el catálogo oficial de Banxico (https://www.banxico.org.mx/SieAPIRest/service/v1/doc/catalogoSeries): `SF43718` = "Pesos por Dólar. FIX." y `SF46410` = "Euro.".
- Trabajo diario con pg_cron: `banxico-fx-diario`, `0 20 * * 1-5` (14:00 de CDMX, lunes a viernes). Lo crea la migración `20261224000001_banxico_cron.sql`. Lee de Supabase Vault la URL del proyecto (`project_url`) y la llave pública de la app (`banxico_cron_key`), así que ninguna llave queda escrita en el código.

### Si algún día cambias el token

Supabase → **Edge Functions → Secrets** → edita `BANXICO_TOKEN`. No hace falta volver a subir la función.

### Para revisar que sigue funcionando

- Supabase → **Integrations → Cron → banxico-fx-diario**: historial de ejecuciones.
- **Table Editor → exchange_rates**: una fila USD y una EUR por día hábil.

### Si cambias la llave pública (anon) del proyecto

Actualiza el secreto de Vault en Supabase → **SQL Editor**:

```sql
select vault.update_secret((select id from vault.secrets where name = 'banxico_cron_key'), '<nueva llave anon>');
```

## Detalles técnicos

- `transactions.original_amount` (centavos de la moneda original), `currency` (`USD`/`EUR`), `fx_rate_micro` (pesos por unidad × 1,000,000, entero). Las tres van juntas o ninguna (constraint `moneda_completa`).
- `exchange_rates`: la app solo puede leer (RLS); escribe la función con la llave de servicio, que Supabase le da sola.
- La lectura de la respuesta de Banxico está en `supabase/functions/_shared/banxico.ts` y tiene pruebas en `src/lib/finance/__tests__/fx.test.ts`.
