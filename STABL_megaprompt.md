Vas a construir de principio a fin el MVP de STABL, una app móvil de finanzas personales para México. Trabaja de forma autónoma hasta terminar. NO te detengas a preguntarme nada: cuando algo no esté definido, toma la decisión más razonable, anótala en docs/DECISIONES.md y sigue.

# QUÉ ES STABL

- Nombre: STABL. Lema: "Tranquilidad financiera". Logo: un paraguas con un símbolo de dinero (haz un ícono simple en SVG con esa idea para el ícono de la app y el splash).
- Le dice al usuario cuánto puede gastar hasta su siguiente quincena sin quedarse corto. Registra su ingreso, sus gastos fijos y variables, marca pagos y aparta dinero para metas.
- Español de México, moneda MXN, tono cercano, nunca culpar al usuario.

# STACK (obligatorio)

- React Native + Expo (Expo Router), TypeScript estricto, sin `any`.
- Supabase (Postgres + Auth + RLS). Usa Supabase local con `npx supabase start` (Docker). Si Docker no está disponible, deja todo listo para conectar un proyecto en la nube con `.env` y sigue.
- TanStack Query, react-hook-form + zod, date-fns (+ date-fns-tz), Jest, PostHog (analítica).
- Login solo con correo y contraseña (Apple y Google quedan fuera).

# REGLAS DE DINERO (lo más importante: no te equivoques aquí)

1. Montos SIEMPRE en centavos como enteros (bigint en la base). Nunca float.
2. El saldo nunca se guarda: se calcula desde las transacciones.
3. Periodo configurable en Ajustes y onboarding:
   - Mensual: el usuario elige el día de inicio (por defecto 1). Ej.: inicio día 15 → del 15 al 14 del mes siguiente.
   - Quincenal: el usuario elige los dos días de inicio (por defecto 1 y 16).
   - Si el día no existe en el mes, se usa el último día. Zona horaria America/Monterrey.
4. Ingresos:
   - Tipo de ingreso en el perfil: FIJO o VARIABLE.
   - Fijo: se suma solo al inicio de cada periodo.
   - Variable (freelancers, comisiones): el usuario define un ingreso mínimo estimado por periodo que se usa para calcular; los ingresos reales los registra él y reemplazan al estimado cuando lo superan.
   - Ingreso extra: se suma al periodo con etiqueta (bono, aguinaldo, PTU, venta, freelance, otro) y NO cambia el fijo.
5. Gastos:
   - FIJO (plantilla): nombre, monto, categoría, frecuencia, día de vencimiento, domiciliado. Al iniciar un periodo se crea una transacción PENDIENTE por cada vencimiento dentro del periodo. Domiciliado = se marca pagado solo en su fecha.
   - VARIABLE (plantilla): presupuesto por periodo; los gastos registrados contra ella lo consumen.
   - SUELTO: sin plantilla, se guarda como pagado.
6. Estados: pendiente, pagado, vencido (pendiente con fecha pasada; sigue contando como comprometido).
7. Ajuste de saldo: el usuario puede corregir su saldo a mano. Se guarda como transacción tipo "ajuste" (+ o −) con nota, cuenta en Tengo y se ve en el Historial. Nunca se sobrescribe un número.
8. Fórmulas del periodo actual:
   - Tengo = ingresos + sobrante aceptado ± ajustes − gastos pagados − apartados netos a metas
   - Comprometido = fijos pendientes y vencidos + Σ max(0, presupuesto variable − gastado)
   - Saldo libre = Tengo − Comprometido
   - Por día = Saldo libre / días que faltan del periodo (incluye hoy); si Saldo libre ≤ 0, es 0.
9. Si un gasto supera el Saldo libre: advertencia con el faltante y botón "Agregar de todos modos". Se permite negativo.
10. Cierre de periodo (al abrir la app en periodo nuevo): por cada pendiente o vencido anterior, "Pasar al siguiente" o "Descartar"; si se pasa, preguntar si hubo recargo y guardarlo como gasto en la categoría "Recargos e intereses". Si sobró dinero: "Sumar a este periodo", "Mandar a una meta" o "Nada".
11. Metas: apartar resta del Saldo libre; retirar lo regresa; no se puede retirar más de lo acumulado. Con fecha objetivo, mostrar cuánto apartar por periodo (redondeo hacia arriba). Si Saldo libre < 0 y hay metas con dinero, sugerir un retiro.
12. Frecuencias: semanal, quincenal, mensual, bimestral, trimestral, semestral, anual, cada N meses. Si el día no existe en el mes (31 en abril), vence el último día.
13. Grupos de gastos: el usuario puede juntar varias plantillas en un grupo (ej. "Servicios hogar" = luz + agua + internet). En Inicio el grupo aparece como una fila con la suma y cuántos pagos faltan; al tocarlo se ven y se pagan los gastos individuales. Se puede editar, renombrar y deshacer el grupo.

# CATEGORÍAS POR DEFECTO

Vivienda, Servicios, Internet y celular, Suscripciones, Educación, Seguros, Tarjetas y préstamos, Súper, Comida fuera, Transporte, Salud, Entretenimiento, Ropa y personal, Otros + "Recargos e intereses" (de sistema). El usuario puede crear, renombrar, ocultar y cambiar el color de cada ícono.

# PANTALLAS

- Login / registro.
- Onboarding de 5 pasos: (1) tipo de ingreso, cada cuánto cobras, cuánto y día de inicio del periodo, (2) elegir gastos fijos de una plantilla típica (renta, luz CFE bimestral, agua, internet, celular, streaming, gasolina) con montos editables, (3) primera meta opcional, (4) crear PIN o activar biometría (opcional), (5) ver tu Saldo libre.
- Tabs: Inicio · Historial · [+] · Metas · Ajustes.
- Inicio: tarjeta celeste con Saldo libre y "≈ $X por día hasta el DÍA"; Tengo y Comprometido; barra del periodo; Próximos pagos y grupos por fecha con chips (Hoy / En N días / Vencido) y deslizar para marcar pagado; variables con barra de consumo; "Pagados (N)" colapsado; tocar el Saldo libre oculta los montos; tocar Tengo permite hacer un ajuste de saldo.
- [+]: registrar gasto en 2 toques (monto → categoría); opcionales colapsados; pestaña de ingreso extra; 4 atajos con los gastos más repetidos.
- Historial: por periodo; vista Calendario (gastos por día y categoría) y vista Resumen (ingresos, gastos, sobrante, barras por categoría, % vs periodo anterior) + sección "Lo que vimos" con máximo 3 insights por reglas, sin IA:
  - categoría que más subió vs periodo anterior (si subió más de 20%),
  - cuánto se pagó en recargos e intereses,
  - pagos vencidos del periodo,
  - avance de metas,
  - cada insight con una recomendación corta y concreta (ej. "Comida fuera subió 32%. Si pones un presupuesto de $1,500, ahorrarías ~$700 por quincena").
- Suscripciones (desde Ajustes y accesible desde Inicio): lista de gastos fijos de la categoría Suscripciones con fecha de cobro, total mensual y total anual; aviso si el monto cambió respecto al cobro anterior.
- Metas: lista con progreso; detalle con apartar, retirar, plan e historial.
- Revisión semanal: el domingo, una pantalla de 1 minuto con la semana (gastado, pagos hechos, lo que viene la próxima semana, avance de metas). Se abre desde una notificación o desde Inicio.
- Ajustes: ingreso y periodo, categorías y colores, gastos fijos, variables y grupos, suscripciones, modo claro/oscuro, moneda (solo MXN por ahora, pero guarda el campo en el perfil para el futuro), PIN/biometría, cambiar PIN (pide el PIN actual primero), bloqueo automático (inmediato, 1 min, 5 min, desactivado), notificaciones, exportar CSV, borrar cuenta, cerrar sesión.

# NOTIFICACIONES (locales, MÁXIMO 1 al día: si hay varias, agrúpalas en una)

Prioridad de mayor a menor:

1. Pagos que vencen hoy (9:00).
2. Suscripción que se cobra en 3 días.
3. "Faltan N días para cerrar el periodo y tienes X pagos pendientes" (3 días antes del cierre).
4. Inicio de periodo nuevo.
5. Avance de metas (al llegar al 25%, 50%, 75% y 100%).
6. Revisión semanal (domingo 7:00 pm).
   Pide el permiso cuando el usuario cree su primer gasto fijo, no al abrir la app.

# CELEBRAR Y NO CANSAR

- Celebraciones pequeñas: cerrar el periodo con saldo a favor, metas al 50% y 100%, primer periodo completo.
- Si el usuario no registra nada en 5 días: mensaje amable en Inicio ("¿Retomamos? Captura solo lo grande"), nunca culpa.
- Sin rachas ni gamificación agresiva.

# DISEÑO

Celeste #4FB3E8, texto #14232E, fondo #F5F8FA, tarjetas redondeadas, modo oscuro. Verde = a favor, ámbar = atención, rojo SOLO para vencido y sobregiro, siempre con signo o ícono además del color. Formato $1,234.

# DATOS (todas las tablas con RLS: user_id = auth.uid())

profiles, categories, expense_templates, expense_groups, periods, transactions (tipos: ingreso, gasto, ajuste), goals, goal_movements. Un trigger crea perfil y categorías al registrarse. Seed con un usuario de prueba y un mes típico.

# ANALÍTICA (PostHog, sin montos ni datos personales en los eventos)

Eventos: onboarding_completed, expense_added, payment_marked_paid, goal_contribution, period_closed, weekly_review_opened. La llave va en `.env`; si no hay llave, la app funciona igual sin enviar eventos.

# FUERA DEL MVP (no lo construyas)

Tarjetas de crédito y MSI, multimoneda real, predicción de gastos, finanzas compartidas, "¿Me alcanza?", pagos/suscripción Pro, widget, conexión bancaria, IA, login con Apple y Google.

# CÓMO TRABAJAR

Hazlo en este orden y no pases a la siguiente fase hasta que la actual esté verde:

1. Setup (Expo, TS, ESLint, Prettier, Jest, scripts `typecheck`, `lint`, `test`, carpetas, tema, ícono, `lib/money.ts`).
2. Base de datos (migraciones, RLS, trigger, seed, tipos generados).
3. Motor financiero en `lib/finance/` como funciones puras, con pruebas ANTES de la implementación. Cubre: periodos con día de inicio configurable, vencimientos de todas las frecuencias, día 31, febrero bisiesto, ingreso variable, ajustes, fórmulas, vencidos, grupos, metas e insights. Caso obligatorio: quincenal, ingreso 10,000, pagados 6,000, fijo pendiente 1,500, variable con presupuesto 2,000 y gastado 800, apartado 500 → Tengo 3,500, Comprometido 2,700, Saldo libre 800.
4. Auth y rutas protegidas.
5. Onboarding.
6. Plantillas, grupos, categorías y suscripciones.
7. Periodos y cierre (idempotente: abrir la app 10 veces no duplica nada).
8. Inicio (incluye ajuste de saldo).
9. Registro rápido.
10. Metas.
11. Historial con insights.
12. Seguridad y cuenta.
13. Notificaciones, revisión semanal y celebraciones.
14. Analítica.

Reglas de trabajo:

- Las pantallas no calculan dinero: solo usan `lib/finance/`.
- Al final de cada fase corre `npm run typecheck`, `npm run lint` y `npm test`. Si algo falla, arréglalo y vuelve a correrlos hasta que pasen.
- Commit al terminar cada fase con mensaje en español.
- Nunca escribas llaves en el código ni montos en console.log.
- Si te atoras más de 3 intentos en algo, déjalo documentado en docs/PROGRESS.md y sigue con lo siguiente.
- Vuelve a leer este archivo al empezar cada fase.

# AL TERMINAR

Dame un reporte corto: qué funciona, qué no, decisiones que tomaste (de docs/DECISIONES.md), resultado de las pruebas y los comandos exactos para correr la app en mi celular con Expo Go.
