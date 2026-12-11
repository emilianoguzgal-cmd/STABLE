-- Los gastos de luz, agua y gas creados desde el onboarding pasan a "recibo variable".
-- Solo cambia el tipo: se conservan monto (primer estimado), fechas, grupo e historial.
-- Solo esos nombres exactos (sin distinguir mayúsculas); cualquier otro gasto queda igual.
update public.expense_templates
set kind = 'recibo', updated_at = now()
where kind = 'fijo'
  and lower(btrim(name)) in ('luz cfe', 'agua', 'gas');

comment on column public.expense_templates.amount is
  'Fijo: monto de cada vencimiento. Recibo: monto capturado (primer estimado). Variable: presupuesto por periodo.';
