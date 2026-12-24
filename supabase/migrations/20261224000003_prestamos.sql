-- Préstamos personales: "Le presté" y "Me prestaron", con abonos parciales.
-- No son gastos ni ingresos: mueven "En tu cuenta" en el periodo donde pasan.
-- El saldo no se guarda: es el monto menos la suma de abonos.

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- le_preste: yo presté (me deben) · me_prestaron: me prestaron (debo)
  direction text not null check (direction in ('le_preste', 'me_prestaron')),
  person text not null check (char_length(person) between 1 and 60),
  amount bigint not null check (amount > 0),
  date date not null,
  due_date date,
  note text check (note is null or char_length(note) <= 200),
  -- Periodo donde el dinero salió o entró
  period_id uuid not null references public.periods (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index loans_user_idx on public.loans (user_id);
create index loans_period_idx on public.loans (user_id, period_id);
-- Sin internet: gana el cambio más reciente
create trigger loans_touch before update on public.loans
  for each row execute function public.touch_updated_at_lww();

create table public.loan_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  loan_id uuid not null references public.loans (id) on delete cascade,
  amount bigint not null check (amount > 0),
  date date not null,
  period_id uuid not null references public.periods (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index loan_payments_loan_idx on public.loan_payments (loan_id);
create index loan_payments_period_idx on public.loan_payments (user_id, period_id);

-- Los abonos no pueden pasar del monto del préstamo (ni bajar el monto por debajo de lo abonado)
create or replace function public.check_loan_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_loan uuid;
  v_amount bigint;
  v_paid bigint;
begin
  -- (PL/pgSQL no corta la evaluación: cada tabla en su propia rama)
  if tg_table_name = 'loans' then
    v_loan := new.id;
  else
    v_loan := new.loan_id;
  end if;
  select amount into v_amount from public.loans where id = v_loan;
  if v_amount is null then
    return new;
  end if;
  select coalesce(sum(amount), 0) into v_paid from public.loan_payments where loan_id = v_loan;
  if v_paid > v_amount then
    raise exception 'Los abonos no pueden pasar del monto del préstamo';
  end if;
  return new;
end;
$$;

create constraint trigger loan_payments_no_pasar
after insert or update on public.loan_payments
deferrable initially immediate
for each row execute function public.check_loan_balance();

create constraint trigger loans_no_bajar
after update on public.loans
deferrable initially immediate
for each row execute function public.check_loan_balance();

-- Las referencias deben ser del mismo usuario
create or replace function public.check_loan_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.periods p where p.id = new.period_id and p.user_id = new.user_id) then
    raise exception 'Periodo inválido';
  end if;
  if tg_table_name = 'loan_payments' then
    if not exists (
      select 1 from public.loans l where l.id = new.loan_id and l.user_id = new.user_id) then
      raise exception 'Préstamo inválido';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.check_loan_owner() from public, anon, authenticated;

create trigger loans_owner before insert or update on public.loans
  for each row execute function public.check_loan_owner();
create trigger loan_payments_owner before insert or update on public.loan_payments
  for each row execute function public.check_loan_owner();

alter table public.loans enable row level security;
alter table public.loan_payments enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['loans', 'loan_payments'] loop
    execute format(
      'create policy "propio_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "propio_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "propio_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format(
      'create policy "propio_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end;
$$;
