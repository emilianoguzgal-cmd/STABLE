-- Pro: multimoneda. `amount` sigue en centavos de peso (MXN, moneda base).
-- De un movimiento en USD/EUR se guarda el monto original, la moneda y el tipo de cambio usado.

alter table public.transactions
  add column original_amount bigint,
  add column currency text check (currency in ('USD', 'EUR')),
  -- Pesos por unidad × 1,000,000 (entero)
  add column fx_rate_micro bigint check (fx_rate_micro > 0 and fx_rate_micro <= 500000000);

alter table public.transactions
  add constraint moneda_completa check (
    (currency is null and original_amount is null and fx_rate_micro is null)
    or (currency is not null and original_amount is not null and original_amount <> 0
        and fx_rate_micro is not null)
  );

-- Tipos de cambio de Banxico (FIX dólar y euro), uno por día.
-- La app solo los lee; los escribe la Edge Function banxico-fx con la llave de servicio.
create table public.exchange_rates (
  currency text not null check (currency in ('USD', 'EUR')),
  date date not null,
  rate_micro bigint not null check (rate_micro > 0),
  source text not null default 'banxico',
  created_at timestamptz not null default now(),
  primary key (currency, date)
);

alter table public.exchange_rates enable row level security;

create policy "leer_tipos_de_cambio" on public.exchange_rates
  for select to authenticated using (true);
