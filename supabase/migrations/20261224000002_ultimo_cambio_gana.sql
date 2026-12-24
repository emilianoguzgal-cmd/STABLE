-- Modo sin internet: si el mismo movimiento se cambió en dos lugares, gana el cambio más reciente.
-- La app manda en `updated_at` la hora en que el usuario hizo el cambio (aunque lo suba después).
-- - Si esa hora es anterior a la guardada, el cambio se ignora (ya hay uno más nuevo).
-- - Si no manda hora, se usa la del servidor (como antes).
-- - Una hora en el futuro (reloj del celular adelantado) se recorta a la del servidor.

create or replace function public.touch_updated_at_lww()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at is distinct from old.updated_at then
    if new.updated_at < old.updated_at then
      return null;
    end if;
    new.updated_at := least(new.updated_at, now());
  else
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at_lww();
