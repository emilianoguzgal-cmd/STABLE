-- Pro: tarjetas de crédito y meses sin intereses (MSI). Montos en centavos (bigint).
-- Los estados de cuenta NO se guardan: se calculan desde las compras y los pagos.

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  bank text check (bank is null or char_length(bank) <= 40),
  cut_day smallint not null check (cut_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  credit_limit bigint check (credit_limit is null or credit_limit > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index credit_cards_user_idx on public.credit_cards (user_id);

create trigger credit_cards_touch before update on public.credit_cards
  for each row execute function public.touch_updated_at();

alter table public.credit_cards enable row level security;
create policy "propio_select" on public.credit_cards for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "propio_insert" on public.credit_cards for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "propio_update" on public.credit_cards for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "propio_delete" on public.credit_cards for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Movimientos con tarjeta:
--   card_kind = 'compra': se pagó con la tarjeta (no sale de la cuenta ese día). msi_months ≥ 2 = a MSI.
--   card_kind = 'pago':   pago del estado de cuenta que cortó en card_statement (sí sale de la cuenta).
alter table public.transactions
  add column card_id uuid references public.credit_cards (id) on delete restrict,
  add column card_kind text check (card_kind in ('compra', 'pago')),
  add column msi_months smallint check (msi_months is null or msi_months between 2 and 48),
  add column card_statement date,
  add constraint tarjeta_completa check ((card_id is null) = (card_kind is null)),
  add constraint tarjeta_solo_gasto check (card_id is null or type = 'gasto'),
  add constraint msi_solo_compra check (msi_months is null or card_kind is not distinct from 'compra'),
  add constraint pago_con_estado check (
    (card_kind is not distinct from 'pago') = (card_statement is not null)
  );

create index transactions_card_idx on public.transactions (user_id, card_id)
  where card_id is not null;

-- La tarjeta también debe ser del mismo usuario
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
    if new.card_id is not null and not exists (
      select 1 from public.credit_cards k where k.id = new.card_id and k.user_id = new.user_id) then
      raise exception 'Tarjeta inválida';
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

revoke all on function public.check_same_owner() from public, anon, authenticated;
