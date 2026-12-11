-- Nuevo tipo de gasto: "recibo variable" (fecha de pago fija, monto que cambia: luz, agua, gas).
-- Agregar un valor al enum no modifica ninguna fila existente.
-- Va solo en su archivo: Postgres no deja usar un valor nuevo de enum en la misma transacción.
alter type public.template_kind add value if not exists 'recibo' after 'fijo';
