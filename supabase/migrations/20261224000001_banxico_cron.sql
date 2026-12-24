-- Trabajo diario que llama a la Edge Function banxico-fx (tipo de cambio del dólar y el euro).
-- Lunes a viernes a las 20:00 UTC (14:00 de CDMX), después de que Banxico publica el FIX (~12:00).
-- La URL del proyecto y la llave pública para llamar la función se leen de Supabase Vault
-- (secretos 'project_url' y 'banxico_cron_key'); nunca se escriben en el código.
-- Si no existen (por ejemplo en la base local), el trabajo no hace nada.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.banxico_fx_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'banxico_cron_key';
  if v_url is null or v_key is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/banxico-fx',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke all on function private.banxico_fx_tick() from public, anon, authenticated;

-- Idempotente: si ya existe el trabajo, se reemplaza.
select cron.unschedule(jobid) from cron.job where jobname = 'banxico-fx-diario';
select cron.schedule('banxico-fx-diario', '0 20 * * 1-5', 'select private.banxico_fx_tick()');
