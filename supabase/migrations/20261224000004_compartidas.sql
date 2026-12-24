-- Finanzas compartidas: grupos de 2+ personas con cuenta en STABL.
-- Cada persona solo ve los grupos donde es miembro (RLS con private.is_group_member).

create table public.shared_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  -- Código de invitación: 8 caracteres sin 0/O/1/I
  invite_code text not null unique check (invite_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger shared_groups_touch before update on public.shared_groups
  for each row execute function public.touch_updated_at();

create table public.shared_members (
  group_id uuid not null references public.shared_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Nombre que ven los demás (se copia del perfil al entrar)
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index shared_members_user_idx on public.shared_members (user_id);

create table public.shared_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.shared_groups (id) on delete cascade,
  paid_by uuid not null,
  amount bigint not null check (amount > 0),
  description text not null check (char_length(description) between 1 and 60),
  category_slug text check (category_slug is null or char_length(category_slug) <= 40),
  date date not null,
  split_type text not null check (split_type in ('igual', 'monto', 'porcentaje')),
  -- [{ "user_id": uuid, "amount": centavos }]; suma = amount
  shares jsonb not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_expenses_group_idx on public.shared_expenses (group_id, date desc);
-- Sin internet: gana el cambio más reciente
create trigger shared_expenses_touch before update on public.shared_expenses
  for each row execute function public.touch_updated_at_lww();

create table public.shared_settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.shared_groups (id) on delete cascade,
  from_user uuid not null,
  to_user uuid not null,
  amount bigint not null check (amount > 0),
  date date not null,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index shared_settlements_group_idx on public.shared_settlements (group_id, date desc);

-- ¿Soy miembro? (security definer para no caer en recursión de RLS)
create schema if not exists private;
create or replace function private.is_group_member(gid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shared_members m where m.group_id = gid and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_group_member(uuid) from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_group_member(uuid) to authenticated;

-- Quien pagó y cada parte deben ser miembros; las partes suman el total
create or replace function public.check_shared_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_bad int;
begin
  if jsonb_typeof(new.shares) <> 'array' or jsonb_array_length(new.shares) = 0 then
    raise exception 'Partes inválidas';
  end if;
  if not exists (select 1 from public.shared_members m where m.group_id = new.group_id and m.user_id = new.paid_by) then
    raise exception 'Quien pagó no es del grupo';
  end if;
  select coalesce(sum((s ->> 'amount')::bigint), 0),
         count(*) filter (where (s ->> 'amount')::bigint < 0 or not exists (
           select 1 from public.shared_members m
           where m.group_id = new.group_id and m.user_id = (s ->> 'user_id')::uuid))
    into v_total, v_bad
    from jsonb_array_elements(new.shares) s;
  if v_bad > 0 then
    raise exception 'Partes inválidas';
  end if;
  if v_total <> new.amount then
    raise exception 'Las partes no suman el total';
  end if;
  return new;
end;
$$;
revoke all on function public.check_shared_expense() from public, anon, authenticated;
create trigger shared_expenses_check before insert or update on public.shared_expenses
  for each row execute function public.check_shared_expense();

create or replace function public.check_shared_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.shared_members m
      where m.group_id = new.group_id and m.user_id in (new.from_user, new.to_user)) <> 2 then
    raise exception 'Las dos personas deben ser del grupo';
  end if;
  return new;
end;
$$;
revoke all on function public.check_shared_settlement() from public, anon, authenticated;
create trigger shared_settlements_check before insert or update on public.shared_settlements
  for each row execute function public.check_shared_settlement();

-- Crear grupo (y entrar como miembro) en un solo paso
create or replace function public.create_shared_group(p_name text, p_display_name text)
returns public.shared_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_group public.shared_groups;
  v_code text;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.shared_groups g where g.invite_code = v_code);
  end loop;
  insert into public.shared_groups (name, invite_code, created_by)
  values (trim(p_name), v_code, v_uid)
  returning * into v_group;
  insert into public.shared_members (group_id, user_id, display_name)
  values (v_group.id, v_uid, coalesce(nullif(left(trim(p_display_name), 40), ''), 'Yo'));
  return v_group;
end;
$$;
revoke all on function public.create_shared_group(text, text) from public, anon;
grant execute on function public.create_shared_group(text, text) to authenticated;

-- Entrar con código (o link)
create or replace function public.join_shared_group(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_group uuid;
begin
  if v_uid is null then
    raise exception 'Sin sesión';
  end if;
  select g.id into v_group from public.shared_groups g
  where g.invite_code = upper(p_code) and not g.is_archived;
  if v_group is null then
    raise exception 'Código no válido';
  end if;
  insert into public.shared_members (group_id, user_id, display_name)
  values (v_group, v_uid, coalesce(nullif(left(trim(p_display_name), 40), ''), 'Invitado'))
  on conflict (group_id, user_id) do nothing;
  return v_group;
end;
$$;
revoke all on function public.join_shared_group(text, text) from public, anon;
grant execute on function public.join_shared_group(text, text) to authenticated;

alter table public.shared_groups enable row level security;
alter table public.shared_members enable row level security;
alter table public.shared_expenses enable row level security;
alter table public.shared_settlements enable row level security;

-- Grupos: solo miembros ven y editan (nombre, archivar). Se crean con create_shared_group.
create policy "miembro_select" on public.shared_groups for select to authenticated
  using (private.is_group_member(id));
create policy "miembro_update" on public.shared_groups for update to authenticated
  using (private.is_group_member(id)) with check (private.is_group_member(id));

-- Miembros: ves a los de tus grupos; solo puedes salirte tú (se entra con join/create)
create policy "miembro_select" on public.shared_members for select to authenticated
  using (private.is_group_member(group_id));
create policy "salir" on public.shared_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- Gastos y liquidaciones: cualquier miembro
create policy "miembro_select" on public.shared_expenses for select to authenticated
  using (private.is_group_member(group_id));
create policy "miembro_insert" on public.shared_expenses for insert to authenticated
  with check (private.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "miembro_update" on public.shared_expenses for update to authenticated
  using (private.is_group_member(group_id)) with check (private.is_group_member(group_id));
create policy "miembro_delete" on public.shared_expenses for delete to authenticated
  using (private.is_group_member(group_id));

create policy "miembro_select" on public.shared_settlements for select to authenticated
  using (private.is_group_member(group_id));
create policy "miembro_insert" on public.shared_settlements for insert to authenticated
  with check (private.is_group_member(group_id) and created_by = (select auth.uid()));
create policy "miembro_delete" on public.shared_settlements for delete to authenticated
  using (private.is_group_member(group_id));

-- Tiempo real (respeta RLS)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.shared_expenses, public.shared_settlements, public.shared_members;
  end if;
end;
$$;
