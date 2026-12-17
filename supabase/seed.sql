-- Seed de STABL: usuario de prueba con un mes típico.
-- Correo: prueba@stabl.mx   Contraseña: stabl1234
-- Las fechas son relativas a hoy (zona America/Monterrey) para que el periodo actual siempre tenga datos.
-- Llaves de idempotencia iguales a las de la app:
--   ingreso fijo: 'income:<id_periodo>'   pendientes: 'tpl:<template_id>:<fecha>'

do $$
declare
  uid uuid := '11111111-1111-4111-8111-111111111111';
  hoy date := (now() at time zone 'America/Monterrey')::date;
  cur_start date;
  cur_end date;
  prev_start date;
  prev_end date;
  per_prev uuid;
  per_cur uuid;
  g_serv uuid;
  c_vivienda uuid; c_serv uuid; c_inet uuid; c_subs uuid; c_super uuid; c_comida uuid;
  c_transp uuid; c_salud uuid; c_entre uuid; c_recargos uuid;
  t_renta uuid; t_luz uuid; t_agua uuid; t_internet uuid; t_cel uuid; t_netflix uuid; t_spotify uuid;
  t_super uuid; t_gas uuid; t_comida uuid;
  goal_fondo uuid; goal_viaje uuid;
  r record;
  d date;
  dd int;
  last_day int;
  per uuid;
  st public.transaction_status;
begin
  -- Usuario de prueba (el trigger crea perfil y categorías)
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated',
    'prueba@stabl.mx', extensions.crypt('stabl1234', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"display_name":"Ana"}', now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
    jsonb_build_object('sub', uid::text, 'email', 'prueba@stabl.mx', 'email_verified', true),
    'email', now(), now(), now());

  update public.profiles set
    display_name = 'Ana', income_type = 'fijo', income_amount = 1400000,
    period_type = 'quincenal', period_start_day1 = 1, period_start_day2 = 16,
    onboarding_completed = true
  where user_id = uid;

  -- Periodos quincenales 1–15 y 16–fin de mes
  if extract(day from hoy) >= 16 then
    cur_start := date_trunc('month', hoy)::date + 15;
    cur_end := (date_trunc('month', hoy) + interval '1 month - 1 day')::date;
    prev_start := date_trunc('month', hoy)::date;
    prev_end := prev_start + 14;
  else
    cur_start := date_trunc('month', hoy)::date;
    cur_end := cur_start + 14;
    prev_start := (date_trunc('month', hoy) - interval '1 month')::date + 15;
    prev_end := cur_start - 1;
  end if;

  insert into public.periods (user_id, start_date, end_date, status, close_reviewed, closed_at)
    values (uid, prev_start, prev_end, 'cerrado', true, now()) returning id into per_prev;
  insert into public.periods (user_id, start_date, end_date, status, carryover_amount, close_reviewed)
    values (uid, cur_start, cur_end, 'abierto', 85000, true) returning id into per_cur;

  select id into c_vivienda from public.categories where user_id = uid and slug = 'vivienda';
  select id into c_serv from public.categories where user_id = uid and slug = 'servicios';
  select id into c_inet from public.categories where user_id = uid and slug = 'internet_celular';
  select id into c_subs from public.categories where user_id = uid and slug = 'suscripciones';
  select id into c_super from public.categories where user_id = uid and slug = 'super';
  select id into c_comida from public.categories where user_id = uid and slug = 'comida_fuera';
  select id into c_transp from public.categories where user_id = uid and slug = 'transporte';
  select id into c_salud from public.categories where user_id = uid and slug = 'salud';
  select id into c_entre from public.categories where user_id = uid and slug = 'entretenimiento';
  select id into c_recargos from public.categories where user_id = uid and slug = 'recargos';

  insert into public.expense_groups (user_id, name) values (uid, 'Servicios hogar') returning id into g_serv;

  -- Plantillas fijas (ancla: el mes anterior al periodo previo)
  insert into public.expense_templates (user_id, kind, name, amount, category_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Renta', 700000, c_vivienda, 'mensual', 1, (date_trunc('month', prev_start) - interval '1 month')::date, false)
    returning id into t_renta;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, group_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'recibo', 'Luz CFE', 65000, c_serv, g_serv, 'bimestral', 20, (date_trunc('month', prev_start) + interval '19 days')::date, false)
    returning id into t_luz;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, group_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'recibo', 'Agua', 28000, c_serv, g_serv, 'mensual', 10, (date_trunc('month', prev_start) - interval '1 month' + interval '9 days')::date, false)
    returning id into t_agua;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, group_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Internet', 49900, c_inet, g_serv, 'mensual', 5, (date_trunc('month', prev_start) - interval '1 month' + interval '4 days')::date, true)
    returning id into t_internet;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Celular', 29900, c_inet, 'mensual', extract(day from cur_start + 2)::int, (date_trunc('month', prev_start) - interval '1 month')::date, false)
    returning id into t_cel;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Netflix', 29900, c_subs, 'mensual', 18, (date_trunc('month', prev_start) - interval '1 month' + interval '17 days')::date, true)
    returning id into t_netflix;
  insert into public.expense_templates (user_id, kind, name, amount, category_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Spotify', 12900, c_subs, 'mensual', 22, (date_trunc('month', prev_start) - interval '1 month' + interval '21 days')::date, true)
    returning id into t_spotify;

  -- Gimnasio vence mañana (o al cierre) para mostrar un pendiente
  insert into public.expense_templates (user_id, kind, name, amount, category_id, frequency, due_day, anchor_date, is_autopay)
    values (uid, 'fijo', 'Gimnasio', 45000, c_salud, 'mensual', extract(day from least(hoy + 1, cur_end))::int,
            (date_trunc('month', prev_start) - interval '1 month')::date, false);

  -- Plantillas variables (presupuesto por periodo)
  insert into public.expense_templates (user_id, kind, name, amount, category_id)
    values (uid, 'variable', 'Súper', 250000, c_super) returning id into t_super;
  insert into public.expense_templates (user_id, kind, name, amount, category_id)
    values (uid, 'variable', 'Gasolina', 100000, c_transp) returning id into t_gas;
  insert into public.expense_templates (user_id, kind, name, amount, category_id)
    values (uid, 'variable', 'Comida fuera', 120000, c_comida) returning id into t_comida;

  -- Ingreso fijo al inicio de cada periodo
  insert into public.transactions (user_id, period_id, type, amount, status, date, paid_at, income_tag, dedupe_key)
  values
    (uid, per_prev, 'ingreso', 1400000, 'pagado', prev_start, prev_start, 'fijo', 'income:' || per_prev),
    (uid, per_cur, 'ingreso', 1400000, 'pagado', cur_start, cur_start, 'fijo', 'income:' || per_cur);

  -- Vencimientos de plantillas fijas en ambos periodos (mensual y bimestral)
  for r in select * from public.expense_templates where user_id = uid and kind in ('fijo', 'recibo') loop
    d := prev_start;
    while d <= cur_end loop
      last_day := extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))::int;
      dd := least(r.due_day, last_day);
      if extract(day from d)::int = dd
         and (r.frequency = 'mensual'
              or (r.frequency = 'bimestral'
                  and ((extract(year from d) * 12 + extract(month from d))
                       - (extract(year from r.anchor_date) * 12 + extract(month from r.anchor_date)))::int % 2 = 0)) then
        per := case when d < cur_start then per_prev else per_cur end;
        -- Pasados: pagados, salvo el Celular del periodo actual (para mostrar un vencido)
        if d < hoy and not (r.id = t_cel and per = per_cur) then
          st := 'pagado';
        else
          st := 'pendiente';
        end if;
        insert into public.transactions (user_id, period_id, type, amount, status, date, paid_at, category_id, template_id, dedupe_key)
        values (uid, per, 'gasto',
          -- Netflix subió de precio este mes (para el aviso de suscripciones)
          case when r.id = t_netflix and per = per_cur then 32900 else r.amount end,
          st, d, case when st = 'pagado' then d::timestamptz else null end,
          r.category_id, r.id, 'tpl:' || r.id || ':' || d);
      end if;
      d := d + 1;
    end loop;
  end loop;

  -- Gastos variables y sueltos del periodo anterior
  insert into public.transactions (user_id, period_id, type, amount, status, date, paid_at, category_id, template_id, note) values
    (uid, per_prev, 'gasto', 98000, 'pagado', prev_start + 1, prev_start + 1, c_super, t_super, 'Súper quincenal'),
    (uid, per_prev, 'gasto', 112000, 'pagado', prev_start + 8, prev_start + 8, c_super, t_super, null),
    (uid, per_prev, 'gasto', 50000, 'pagado', prev_start + 2, prev_start + 2, c_transp, t_gas, null),
    (uid, per_prev, 'gasto', 45000, 'pagado', prev_start + 9, prev_start + 9, c_transp, t_gas, null),
    (uid, per_prev, 'gasto', 38000, 'pagado', prev_start + 3, prev_start + 3, c_comida, t_comida, 'Tacos'),
    (uid, per_prev, 'gasto', 52000, 'pagado', prev_start + 10, prev_start + 10, c_comida, t_comida, null),
    (uid, per_prev, 'gasto', 35000, 'pagado', prev_start + 6, prev_start + 6, c_salud, null, 'Farmacia'),
    (uid, per_prev, 'gasto', 15000, 'pagado', prev_start + 7, prev_start + 7, c_recargos, null, 'Recargo tarjeta');

  -- Gastos del periodo actual (solo los que ya pasaron)
  insert into public.transactions (user_id, period_id, type, amount, status, date, paid_at, category_id, template_id, note)
  select uid, per_cur, 'gasto', x.amount, 'pagado', least(cur_start + x.off, hoy), least(cur_start + x.off, hoy), x.cat, x.tpl, x.note
  from (values
    (105000::bigint, 0, c_super, t_super, 'Súper quincenal'::text),
    (60000::bigint, 1, c_transp, t_gas, null::text),
    (45000::bigint, 1, c_comida, t_comida, 'Pizza'::text),
    (68000::bigint, 2, c_comida, t_comida, 'Cumpleaños'::text),
    (25000::bigint, 3, c_entre, null::uuid, 'Cine'::text)
  ) as x(amount, off, cat, tpl, note);

  -- Ajuste de saldo de ejemplo
  insert into public.transactions (user_id, period_id, type, amount, status, date, paid_at, note)
    values (uid, per_cur, 'ajuste', -12000, 'pagado', least(cur_start + 2, hoy), now(), 'Efectivo que no anoté');

  -- Metas
  insert into public.goals (user_id, name, target_amount, icon, color)
    values (uid, 'Fondo de emergencia', 3000000, 'umbrella', '#4FB3E8') returning id into goal_fondo;
  insert into public.goals (user_id, name, target_amount, target_date, icon, color)
    values (uid, 'Viaje a Oaxaca', 1500000, (hoy + interval '6 months')::date, 'airplane', '#F2994A') returning id into goal_viaje;

  insert into public.goal_movements (user_id, goal_id, period_id, amount, note) values
    (uid, goal_fondo, per_prev, 500000, null),
    (uid, goal_fondo, per_cur, 300000, null),
    (uid, goal_viaje, per_prev, 200000, null),
    (uid, goal_viaje, per_cur, 150000, null);
end;
$$;
