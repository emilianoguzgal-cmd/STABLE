-- STABL: esquema inicial
-- Reglas: montos SIEMPRE en centavos (bigint). El saldo nunca se guarda: se calcula
-- desde transactions y goal_movements. Todas las tablas con RLS user_id = auth.uid().

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.income_type as enum ('fijo', 'variable');
create type public.period_type as enum ('mensual', 'quincenal');
create type public.template_kind as enum ('fijo', 'variable');
create type public.frequency as enum (
  'semanal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'semestral', 'anual', 'cada_n_meses'
);
create type public.transaction_type as enum ('ingreso', 'gasto', 'ajuste');
-- "vencido" no se guarda: es un pendiente con fecha pasada (se calcula).
create type public.transaction_status as enum ('pendiente', 'pagado', 'descartado');
create type public.income_tag as enum (
  'fijo', 'variable', 'bono', 'aguinaldo', 'ptu', 'venta', 'freelance', 'otro'
);
create type public.period_status as enum ('abierto', 'cerrado');

-- ---------------------------------------------------------------------------
-- Perfiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  income_type public.income_type not null default 'fijo',
  -- Fijo: monto por periodo. Variable: ingreso mínimo estimado por periodo.
  income_amount bigint not null default 0 check (income_amount >= 0),
  period_type public.period_type not null default 'quincenal',
  period_start_day1 smallint not null default 1 check (period_start_day1 between 1 and 31),
  period_start_day2 smallint not null default 16 check (period_start_day2 between 1 and 31),
  currency text not null default 'MXN',
  timezone text not null default 'America/Monterrey',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Categorías
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  -- slug estable para categorías de sistema / por defecto
  slug text,
  icon text not null default 'ellipse',
  color text not null default '#4FB3E8',
  is_system boolean not null default false,
  is_hidden boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, slug)
);
create index categories_user_idx on public.categories (user_id);

-- ---------------------------------------------------------------------------
-- Grupos de gastos
-- ---------------------------------------------------------------------------
create table public.expense_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create index expense_groups_user_idx on public.expense_groups (user_id);

-- ---------------------------------------------------------------------------
-- Plantillas de gasto (fijo y variable)
-- ---------------------------------------------------------------------------
create table public.expense_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind public.template_kind not null,
  name text not null check (char_length(name) between 1 and 60),
  -- Fijo: monto de cada vencimiento. Variable: presupuesto por periodo.
  amount bigint not null check (amount >= 0),
  category_id uuid references public.categories (id) on delete set null,
  group_id uuid references public.expense_groups (id) on delete set null,
  frequency public.frequency,
  every_n_months smallint check (every_n_months is null or every_n_months between 1 and 24),
  due_day smallint check (due_day is null or due_day between 1 and 31),
  due_day2 smallint check (due_day2 is null or due_day2 between 1 and 31),
  -- Primer vencimiento: ancla para semanal y ciclos de varios meses.
  anchor_date date,
  is_autopay boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fijo_requiere_frecuencia check (
    kind = 'variable' or (frequency is not null and anchor_date is not null)
  ),
  constraint cada_n_meses_requiere_n check (
    frequency is distinct from 'cada_n_meses' or every_n_months is not null
  )
);
create index expense_templates_user_idx on public.expense_templates (user_id);

-- ---------------------------------------------------------------------------
-- Periodos
-- ---------------------------------------------------------------------------
create table public.periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  status public.period_status not null default 'abierto',
  -- Sobrante del periodo anterior que el usuario aceptó sumar
  carryover_amount bigint not null default 0 check (carryover_amount >= 0),
  -- El usuario ya revisó el cierre del periodo anterior (pendientes y sobrante)
  close_reviewed boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint periodo_valido check (end_date >= start_date),
  unique (user_id, start_date)
);
create index periods_user_idx on public.periods (user_id, start_date desc);

-- ---------------------------------------------------------------------------
-- Transacciones (ingreso, gasto, ajuste)
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_id uuid not null references public.periods (id) on delete cascade,
  type public.transaction_type not null,
  -- ingreso y gasto: positivo. ajuste: con signo (+ o −).
  amount bigint not null,
  status public.transaction_status not null default 'pagado',
  -- Fecha del movimiento o de vencimiento
  date date not null,
  paid_at timestamptz,
  category_id uuid references public.categories (id) on delete set null,
  template_id uuid references public.expense_templates (id) on delete set null,
  income_tag public.income_tag,
  note text check (note is null or char_length(note) <= 200),
  -- Llave para idempotencia de lo que la app genera sola (ingreso fijo, pendientes)
  dedupe_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint monto_valido check (
    (type = 'ajuste' and amount <> 0) or (type <> 'ajuste' and amount >= 0)
  ),
  constraint ingreso_con_etiqueta check (type <> 'ingreso' or income_tag is not null),
  constraint ajuste_con_nota check (type <> 'ajuste' or note is not null),
  unique (user_id, dedupe_key)
);
create index transactions_period_idx on public.transactions (user_id, period_id);
create index transactions_date_idx on public.transactions (user_id, date desc);
create index transactions_template_idx on public.transactions (template_id);

-- ---------------------------------------------------------------------------
-- Metas y movimientos
-- ---------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  target_amount bigint not null check (target_amount > 0),
  target_date date,
  icon text not null default 'flag',
  color text not null default '#4FB3E8',
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goals_user_idx on public.goals (user_id);

create table public.goal_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  period_id uuid not null references public.periods (id) on delete cascade,
  -- + apartar, − retirar
  amount bigint not null check (amount <> 0),
  note text check (note is null or char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index goal_movements_goal_idx on public.goal_movements (goal_id);
create index goal_movements_period_idx on public.goal_movements (user_id, period_id);

-- No se puede retirar más de lo acumulado
create or replace function public.check_goal_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  saldo bigint;
begin
  select coalesce(sum(amount), 0) into saldo
  from public.goal_movements
  where goal_id = new.goal_id;
  if saldo < 0 then
    raise exception 'No puedes retirar más de lo acumulado en la meta';
  end if;
  return new;
end;
$$;

create constraint trigger goal_balance_no_negativo
after insert or update on public.goal_movements
deferrable initially immediate
for each row execute function public.check_goal_balance();

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger templates_touch before update on public.expense_templates
  for each row execute function public.touch_updated_at();
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();
create trigger goals_touch before update on public.goals
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Integridad: las referencias deben ser del mismo usuario
-- ---------------------------------------------------------------------------
create or replace function public.check_same_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'transactions' then
    if not exists (select 1 from public.periods p where p.id = new.period_id and p.user_id = new.user_id) then
      raise exception 'Periodo inválido';
    end if;
    if new.category_id is not null and not exists (
      select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id) then
      raise exception 'Categoría inválida';
    end if;
    if new.template_id is not null and not exists (
      select 1 from public.expense_templates t where t.id = new.template_id and t.user_id = new.user_id) then
      raise exception 'Plantilla inválida';
    end if;
  elsif tg_table_name = 'expense_templates' then
    if new.category_id is not null and not exists (
      select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id) then
      raise exception 'Categoría inválida';
    end if;
    if new.group_id is not null and not exists (
      select 1 from public.expense_groups g where g.id = new.group_id and g.user_id = new.user_id) then
      raise exception 'Grupo inválido';
    end if;
  elsif tg_table_name = 'goal_movements' then
    if not exists (select 1 from public.goals g where g.id = new.goal_id and g.user_id = new.user_id) then
      raise exception 'Meta inválida';
    end if;
    if not exists (select 1 from public.periods p where p.id = new.period_id and p.user_id = new.user_id) then
      raise exception 'Periodo inválido';
    end if;
  end if;
  return new;
end;
$$;

create trigger transactions_owner before insert or update on public.transactions
  for each row execute function public.check_same_owner();
create trigger templates_owner before insert or update on public.expense_templates
  for each row execute function public.check_same_owner();
create trigger goal_movements_owner before insert or update on public.goal_movements
  for each row execute function public.check_same_owner();

-- ---------------------------------------------------------------------------
-- RLS: cada quien solo ve y toca lo suyo
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.expense_groups enable row level security;
alter table public.expense_templates enable row level security;
alter table public.periods enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.goal_movements enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'expense_groups', 'expense_templates',
    'periods', 'transactions', 'goals', 'goal_movements'
  ] loop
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

-- Las categorías de sistema no se borran
create policy "sin_borrar_sistema" on public.categories as restrictive for delete to authenticated
  using (not is_system);

-- ---------------------------------------------------------------------------
-- Al registrarse: perfil + categorías por defecto
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);

  insert into public.categories (user_id, name, slug, icon, color, is_system, sort_order) values
    (new.id, 'Vivienda', 'vivienda', 'home', '#4FB3E8', false, 1),
    (new.id, 'Servicios', 'servicios', 'flash', '#F2C94C', false, 2),
    (new.id, 'Internet y celular', 'internet_celular', 'wifi', '#2D9CDB', false, 3),
    (new.id, 'Suscripciones', 'suscripciones', 'play-circle', '#9B51E0', false, 4),
    (new.id, 'Educación', 'educacion', 'school', '#7C83FD', false, 5),
    (new.id, 'Seguros', 'seguros', 'shield-checkmark', '#56CCF2', false, 6),
    (new.id, 'Tarjetas y préstamos', 'tarjetas_prestamos', 'card', '#BB6BD9', false, 7),
    (new.id, 'Súper', 'super', 'cart', '#27AE60', false, 8),
    (new.id, 'Comida fuera', 'comida_fuera', 'restaurant', '#F2994A', false, 9),
    (new.id, 'Transporte', 'transporte', 'car', '#6FCF97', false, 10),
    (new.id, 'Salud', 'salud', 'medkit', '#EB5757', false, 11),
    (new.id, 'Entretenimiento', 'entretenimiento', 'game-controller', '#F2994A', false, 12),
    (new.id, 'Ropa y personal', 'ropa_personal', 'shirt', '#BB6BD9', false, 13),
    (new.id, 'Otros', 'otros', 'ellipsis-horizontal', '#828282', false, 14),
    (new.id, 'Recargos e intereses', 'recargos', 'alert-circle', '#C98A0B', true, 99);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Borrar cuenta (el usuario borra solo la suya; cascada borra todo)
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'No autenticado';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.check_same_owner() from public, anon, authenticated;
