-- Pro: gastos anuales (predial, seguro, refrendo) y lo que se aparta cada periodo.
-- El saldo de lo apartado no se guarda: es la suma de annual_set_asides.

create table public.annual_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  amount bigint not null check (amount > 0),
  -- Próxima fecha de pago; al pagarlo pasa al año siguiente
  due_date date not null,
  category_id uuid references public.categories (id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index annual_expenses_user_idx on public.annual_expenses (user_id);
create trigger annual_expenses_touch before update on public.annual_expenses
  for each row execute function public.touch_updated_at();

create table public.annual_set_asides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  annual_expense_id uuid not null references public.annual_expenses (id) on delete cascade,
  period_id uuid not null references public.periods (id) on delete cascade,
  -- + apartar, − usar (al pagar o al retirar)
  amount bigint not null check (amount <> 0),
  created_at timestamptz not null default now()
);
create index annual_set_asides_expense_idx on public.annual_set_asides (annual_expense_id);
create index annual_set_asides_period_idx on public.annual_set_asides (user_id, period_id);

-- No se puede usar más de lo apartado
create or replace function public.check_annual_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  saldo bigint;
begin
  select coalesce(sum(amount), 0) into saldo
  from public.annual_set_asides
  where annual_expense_id = new.annual_expense_id;
  if saldo < 0 then
    raise exception 'No puedes usar más de lo apartado';
  end if;
  return new;
end;
$$;

create constraint trigger annual_balance_no_negativo
after insert or update on public.annual_set_asides
deferrable initially immediate
for each row execute function public.check_annual_balance();

-- Las referencias deben ser del mismo usuario
create or replace function public.check_annual_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'annual_expenses' then
    if new.category_id is not null and not exists (
      select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id) then
      raise exception 'Categoría inválida';
    end if;
  elsif tg_table_name = 'annual_set_asides' then
    if not exists (
      select 1 from public.annual_expenses a where a.id = new.annual_expense_id and a.user_id = new.user_id) then
      raise exception 'Gasto anual inválido';
    end if;
    if not exists (select 1 from public.periods p where p.id = new.period_id and p.user_id = new.user_id) then
      raise exception 'Periodo inválido';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.check_annual_owner() from public, anon, authenticated;

create trigger annual_expenses_owner before insert or update on public.annual_expenses
  for each row execute function public.check_annual_owner();
create trigger annual_set_asides_owner before insert or update on public.annual_set_asides
  for each row execute function public.check_annual_owner();

alter table public.annual_expenses enable row level security;
alter table public.annual_set_asides enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['annual_expenses', 'annual_set_asides'] loop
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
