-- Login con Google: el nombre llega en raw_user_meta_data como full_name o name
-- (el registro con correo sigue usando display_name). Solo cambia el trigger de registro.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    nullif(left(trim(coalesce(
      new.raw_user_meta_data ->> 'display_name',
      split_part(new.raw_user_meta_data ->> 'full_name', ' ', 1),
      split_part(new.raw_user_meta_data ->> 'name', ' ', 1),
      ''
    )), 40), '')
  );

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

revoke all on function public.handle_new_user() from public, anon, authenticated;
