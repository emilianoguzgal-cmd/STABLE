# Decisiones tomadas durante el MVP

Cada decisión que el documento original no definía, con la razón.

## Setup

1. **Expo SDK 58 + Expo Router en `src/app/`**. Es la versión que instala `create-expo-app` hoy; las rutas viven en `src/app` (convención actual de Expo).
2. **Alias `@/` → `src/`** para imports.
3. **`noUncheckedIndexedAccess` activado** además de `strict`, para que TypeScript obligue a validar accesos a arreglos (útil con dinero).
4. **Formato de dinero**: `$1,234` sin centavos cuando son `.00`; con centavos cuando no (`$1,234.50`). Negativos con signo menos tipográfico `−$500`.
5. **Captura de montos por texto** (`parseMoneyInput`) para nunca convertir con floats; máximo 2 decimales.
6. **"Por día" redondea hacia abajo** (al centavo) para nunca prometer de más.
7. **Ícono**: paraguas blanco con signo `$` sobre celeste `#4FB3E8`, generado desde `assets/brand/stabl-icon.svg` a PNG.

## Base de datos

8. **`bigint` en la base → `number` en TypeScript.** Es seguro hasta 9 × 10¹⁵ centavos; siempre se valida que sea entero (`assertCents`).
9. **"Vencido" no se guarda**: es un pendiente con fecha pasada. Se agregó el estado **`descartado`** para el cierre de periodo ("Descartar"), así queda en el historial sin contar en nada.
10. **Idempotencia con `dedupe_key`** único por usuario: `income:<inicio>` para el ingreso fijo y `tpl:<plantilla>:<fecha>` para cada pendiente. Abrir la app 10 veces no duplica nada.
11. **El sobrante aceptado vive en `periods.carryover_amount`** (no es una transacción, porque los tipos de transacción son solo ingreso/gasto/ajuste).
12. **Ajustes**: `type = 'ajuste'` con monto con signo y nota obligatoria (constraint).
13. **No se puede retirar más de lo acumulado**: además de la validación en la app, un trigger en `goal_movements` lo impide en la base.
14. **Validación de dueño**: un trigger evita que una transacción apunte a un periodo, categoría o plantilla de otro usuario (además de RLS).
15. **Borrar cuenta**: función `delete_my_account()` (security definer) que borra al usuario de `auth.users`; todo se borra en cascada.
16. **Seed**: usuario `prueba@stabl.mx` / `stabl1234`, quincenal 1 y 16, ingreso fijo $14,000, con periodo anterior cerrado y actual con gastos, un vencido (Celular), un pendiente (Gimnasio), un ajuste, grupo "Servicios hogar" y 2 metas. Las fechas se calculan relativas a hoy.
17. **Contraseña mínima de 8 caracteres** en Supabase Auth.

## Motor financiero

18. **Gastos fijos quincenales** = dos días al mes (`due_day` y `due_day2`; si no hay segundo día, 15 días después/antes).
19. **Ancla de una plantilla nueva** = primer vencimiento en o después de hoy. Así una plantilla recién creada no aparece de golpe como "vencida".
20. **Ingreso variable**: base = ingresos con etiqueta `variable` (o `fijo`); se usa `max(estimado, base)`. Los extras (bono, aguinaldo, PTU, venta, freelance, otro) siempre se suman aparte.
21. **Advertencia de gasto**: se calcula el Saldo libre antes y después. Un gasto contra una plantilla variable con presupuesto disponible no mueve el Saldo libre (ya estaba comprometido); solo avisa si el resultado queda negativo.
22. **Sobrante al cerrar** = `max(0, Σ Tengo de los periodos anteriores sin cerrar)`. Si quedó negativo no se arrastra (se ofrece el ajuste de saldo, sin culpar).
23. **"Mandar a una meta"** el sobrante: se suma como sobrante al periodo nuevo y en el mismo periodo se aparta a la meta (efecto neto 0 en el Saldo libre, queda todo trazable).
24. **Si el usuario vuelve después de varios periodos**, se crean hasta 6 periodos faltantes (con su ingreso y pendientes) para que el cierre pueda revisarlos.
25. **Recargo** al pasar un pendiente: se guarda como gasto **pendiente** con fecha de hoy en el periodo nuevo, categoría "Recargos e intereses".
26. **Chip "Mañana"** para 1 día (en lugar de "En 1 día").
27. **Insight de subida**: el presupuesto sugerido es lo gastado el periodo anterior redondeado a $100; el ahorro es la diferencia con lo gastado ahora. La categoría de recargos no participa (tiene su propio insight).
28. **Notificaciones**: la del día sale a la hora del aviso de mayor prioridad y su texto junta todos los avisos del día. El avance de metas se avisa a las 8:00 pm del día en que se cruza el hito. Hoy no se programa nada cuya hora ya pasó.
29. **"Por día"** redondea hacia abajo; el "por periodo" de metas redondea hacia arriba.

## Auth y navegación

30. **Rutas protegidas con `Stack.Protected`** (API de Expo Router 58): sin sesión → `(auth)`; con sesión sin onboarding → `onboarding`; con onboarding → `(tabs)` y el resto.
31. **Sesión en AsyncStorage** (recomendación de Supabase para React Native; SecureStore tiene límite de 2 KB). El PIN sí va en SecureStore.
32. **Si falta `.env`** la app muestra "Falta configurar STABL" en lugar de tronar.
33. **El nombre del registro** se guarda en `profiles.display_name` desde el trigger (migración 2).
34. **`@expo/vector-icons` (Ionicons)** para íconos; los nombres de ícono de las categorías son de Ionicons.

## Onboarding

35. **Gasolina va como presupuesto variable** (no como fijo): se gasta en varias cargas, así que encaja mejor como "variable con presupuesto por periodo".
36. **El onboarding es idempotente**: si se interrumpe y se repite, primero limpia lo que haya quedado (el usuario todavía no tiene datos reales) y vuelve a guardar.
37. **El primer periodo de la cuenta ya nace "revisado"** (no hay nada que cerrar).
38. **El PIN es requisito para la biometría**: si la huella/rostro falla, se usa el PIN.
39. **Metas en onboarding**: fecha objetivo opcional en 3, 6 o 12 meses (se puede cambiar después).
40. **El permiso de notificaciones** se pide al continuar del paso 2 solo si eligió al menos un gasto fijo (o al crear el primer gasto fijo en Ajustes).
41. **Prueba de integración** (`npm run test:integration`) contra Supabase local: verifica que el onboarding + 10 sincronizaciones no duplican periodos ni transacciones.

## Plantillas, grupos y categorías

42. **Rutas de configuración en `/config/*`** (no `/ajustes/*`) para no chocar con la pestaña Ajustes.
43. **Borrar una plantilla = desactivarla** (`is_active = false`): deja de generar pagos y su historial se conserva. Sus pendientes del periodo actual se quitan.
44. **Editar una plantilla fija** borra sus pendientes generados del periodo actual y los vuelve a generar (con el monto o fechas nuevos). Los pendientes "pasados" de periodos anteriores no se tocan.
45. **Próximo cobro en frecuencias de varios meses** (bimestral, trimestral, anual…): el usuario elige el mes del próximo cobro; eso fija el ancla del ciclo.
46. **Un grupo necesita al menos 2 gastos fijos**; un gasto solo puede estar en un grupo (si se elige en otro, se mueve). "Deshacer grupo" borra el grupo y los gastos vuelven a verse sueltos.
47. **Categorías**: se pueden crear (nombre, ícono de una lista corta y color), renombrar, ocultar y cambiar de color. "Recargos e intereses" es de sistema: no se renombra, no se oculta ni se borra (también protegido por RLS).
48. **Suscripciones** = gastos fijos activos de la categoría "Suscripciones". El aviso de cambio de precio compara los dos últimos cobros (pagados o pendientes, sin descartados).

## Periodos y cierre

49. **Sincronización al abrir y al volver a la app** (`useAppSync`): crea el periodo actual (y los que falten), genera ingreso fijo y pendientes, marca domiciliados. Si no hay conexión, no molesta: reintenta al volver.
50. **El cierre se muestra** cuando hay periodos anteriores con estado `abierto`. Es pantalla completa y no se puede cerrar con gesto (hay que decidir), pero cada decisión se guarda al momento.
51. **Cierre idempotente**: primero se marcan como `cerrado` los periodos que sigan abiertos; si ya no había ninguno (doble toque, otra sesión), no se vuelve a aplicar el sobrante. El recargo usa `dedupe_key = recargo:<id del pendiente>`. Verificado con prueba de integración.
52. **Sobrante con ingreso variable**: para el cierre se usa solo lo que realmente entró (no el estimado), para no inventar dinero.
53. **"Nada"** con el sobrante = no se suma (útil si ya lo gastó en efectivo o lo tiene en otro lado).

## Inicio

54. **Deslizar a la derecha** marca pagado un pago suelto. Los grupos no se deslizan: se tocan para ver y pagar cada gasto (o "Marcar todos pagados").
55. **Pagar con otro monto** (el recibo cambió): desde el detalle del pago. Si el pago supera lo esperado y deja el Saldo libre en negativo, se advierte con el faltante y se ofrece "Marcar pagado de todos modos".
56. **Ajuste de saldo** con dos modos: "Cuánto tengo" (la app calcula la diferencia) o "Sumar o restar". Siempre se guarda como transacción `ajuste` con nota.
57. **Pagos generados no se borran, se descartan** (si se borraran, la sincronización los volvería a crear). Los movimientos capturados a mano sí se pueden borrar.
58. **Sugerencia de retiro de metas**: si el Saldo libre es negativo y hay metas con dinero, se sugiere tomar de la meta con más dinero, sin pasar de lo acumulado.
59. **"¿Retomamos?"**: se muestra si el último movimiento capturado a mano (no generado) fue hace 5 días o más.
60. **Modo oculto**: tocar la tarjeta de Saldo libre cambia todos los montos por "$ •••" (se recuerda en el teléfono).

## Registro rápido

61. **2 toques**: escribir el monto (el teclado abre solo) → tocar la categoría guarda. Los atajos guardan con 1 toque y siempre hay "Deshacer".
62. **Atajos** = las 4 combinaciones categoría + monto capturadas a mano que más se repiten (mínimo 2 veces) en los últimos 400 días. Si aún no hay, no se muestran.
63. **Presupuesto automático**: si la categoría tiene una plantilla variable activa, el gasto la consume; en "Más opciones" se puede elegir otro presupuesto o ninguno.
64. **Fecha**: hoy, ayer o antier, sin salir del periodo actual.
65. **Ingreso**: para ingreso FIJO la pestaña dice "Ingreso extra" (bono, aguinaldo, PTU, venta, freelance, otro). Para ingreso VARIABLE dice "Ingreso" e incluye "Pago de mi trabajo" (cuenta contra el mínimo estimado) además de los extras.

## Metas

66. **Apartar** resta del Saldo libre (movimiento +) y **retirar** lo regresa (movimiento −), en el periodo actual. Si apartar deja el Saldo libre en negativo, se avisa y se permite "Apartar de todos modos".
67. **Plan por periodo** (con fecha objetivo): lo que falta ÷ periodos hasta la fecha (incluye el actual), redondeado hacia arriba. Si la fecha ya pasó, se sugiere todo lo que falta.
68. **Borrar una meta** solo si está en $0 (primero se retira el dinero). Las metas se pueden renombrar y cambiar monto y fecha.
69. **Hitos 25/50/75/100%** se guardan en el teléfono para el aviso de las 8:00 pm; se celebra en pantalla al llegar al 50% y al 100%.

## Historial

70. **Tres vistas**: Calendario (gasto por día con puntos de color por categoría; tocar un día muestra sus movimientos), Resumen (ingresos, gastos, sobrante, barras por categoría y % vs periodo anterior + "Lo que vimos") y Movimientos (todo, incluidos ajustes, ingresos y descartados).
71. **Sobrante del resumen** = ingresos reales + ajustes − gastos pagados (no incluye el estimado del ingreso variable ni los apartados a metas).
72. **Subidas de gasto en ámbar con flecha** (no en rojo): el rojo se reserva para vencido y sobregiro.

## Seguridad y cuenta

73. **PIN de 4 a 6 números** guardado como SHA-256 con sal aleatoria en SecureStore (nunca en texto ni en la base). También se guarda su longitud para validar al completar los dígitos.
74. **Cambiar PIN pide el PIN actual**; quitar el PIN también. Tras 3 intentos fallidos aparece "¿Olvidaste tu PIN? Entra con tu correo" (borra el PIN local y cierra sesión).
75. **Al cerrar sesión se borra el PIN/biometría** del teléfono (son de esa cuenta en ese teléfono).
76. **Bloqueo automático**: inmediato, 1 min, 5 min o desactivado, medido desde que la app pasa a segundo plano. Al terminar el onboarding no se bloquea de inmediato.
77. **Cambiar el periodo** ajusta las fechas del periodo actual guardado y regenera su ingreso fijo con el monto nuevo (verificado sin duplicados). Los pendientes ya generados se quedan.
78. **Exportar CSV**: todos los movimientos (paginado de 1000 en 1000), montos en pesos con punto decimal, gastos en negativo, con BOM para Excel y protección contra fórmulas. Se comparte con el menú del sistema.
79. **Borrar cuenta**: doble confirmación (escribir "BORRAR"); borra el usuario y todo en cascada, limpia el PIN y cierra sesión.
80. **Moneda**: se muestra MXN (solo lectura); el campo `currency` ya existe en el perfil.

## Notificaciones, revisión semanal y celebraciones

81. **Notificaciones locales programadas para 14 días** y reprogramadas al abrir la app y cada vez que cambian los pagos del periodo. Máximo una por día: se juntan en un solo texto, a la hora del aviso más importante.
82. **Sin montos en las notificaciones** (solo nombres de pagos y porcentajes de metas).
83. **Los vencidos se avisan como "de hoy"** (siguen pendientes). Los vencimientos futuros se proyectan desde las plantillas aunque su periodo aún no exista.
84. **Revisión semanal**: semana de lunes a domingo; se abre desde la notificación del domingo 7:00 pm o desde una tarjeta en Inicio los domingos y lunes. Se puede apagar en Ajustes → Notificaciones.
85. **Celebraciones**: modal pequeño con vibración suave (primer periodo completo, cierre con saldo a favor, meta al 50% y al 100%). Sin rachas ni puntos.

## Analítica

86. **PostHog solo si hay `EXPO_PUBLIC_POSTHOG_KEY`**; sin llave no se crea el cliente y `track()` no hace nada.
87. **Eventos anónimos por dispositivo**: no se llama `identify` (ni correo ni id de usuario). Al cerrar sesión se hace `reset()`.
88. **Filtro de privacidad en `track()`**: cualquier propiedad cuyo nombre parezca monto, saldo, correo, nombre o nota se elimina antes de enviar. Sin captura automática de pantallas, ciclo de vida ni grabación de sesión.
89. **Propiedades que sí se mandan**: tipo de gasto (suelto/variable), origen (categoría/atajo/deslizar/detalle/grupo), banderas (excedió, editado, tiene fecha objetivo) y conteos.

## Verificación final

90. **Prueba de humo en navegador** (Expo web + Chromium sin interfaz): login con el usuario de prueba, las 5 pestañas, registro → onboarding completo → gasto → apartar a meta → gastos, suscripciones y revisión semanal. Sin errores en consola. En web las notificaciones se desactivan (no existen en navegador).
91. **Insight de "subida"** ignora pagos de plantillas fijas (renta, luz bimestral…): solo compara gasto variable y suelto, que es el que el usuario puede ajustar.

## Rediseño visual (diciembre 2026)

- Celeste de marca `#38C8FD` (tomado del PDF de diseño) con texto oscuro encima; azul `#0F6A99` para enlaces e íconos, porque el celeste no contrasta sobre blanco.
- Rojo solo para vencido y sobregiro. Errores, presupuestos excedidos y borrados usan ámbar o neutro con ícono.
- Inicio muestra un solo aviso a la vez: retiro de meta, luego revisión semanal, luego "¿Retomamos?".
- Del PDF no se copió: "Pendiente" en rojo, menú lateral, cuadrícula de 12 meses, dona de gastos ni encabezado alto fuera de Inicio.
- Si no se puede leer el perfil (sin conexión) se muestra un error con "Reintentar" en vez del onboarding.
- Con montos ocultos también se tapan los montos dentro de textos y el color rojo.

## Funciones Pro (diciembre 2026)

### Planes

92. **Configuración única en `src/lib/planConfig.ts`**: límites gratis (`maxActiveGoals`, hoy 1), funciones Pro con su título y descripción, y precios en centavos. `src/lib/plan.ts` expone `usePlan()`; la fuente del plan es una sola función (`usePlanSource`) para cambiarla por RevenueCat.
93. **Canal "preview" detectado al publicar**: en Expo Go `Updates.channel` siempre es `null`, así que `app.config.js` escribe `extra.stablCanal = "preview"` cuando corre `npm run publicar`. Sin eso (build de tienda) no existe "Simular Pro" y el plan es gratis.
94. **"Simular Pro" se guarda en el teléfono** (AsyncStorage), no en la base: es solo para probar.
95. **Lo bloqueado se ve, pero no estorba**: las pantallas Pro muestran una tarjeta con qué hacen y "Conocer Pro"; las entradas Pro en listas llevan una etiqueta "Pro". Nada gratis se oculta ni se interrumpe con ventanas.
96. **Al quitar Pro los datos se conservan** (tarjetas, gastos anuales…) y se bloquean sus pantallas. Excepción: los pagos de tarjetas ya registradas siguen en "Por pagar", porque es dinero que se debe y quitarlo inflaría el Saldo libre.

### Login con Google

97. **OAuth con navegador del sistema** (`expo-web-browser`, incluido en Expo Go): Supabase da la URL de Google (`skipBrowserRedirect`), `openAuthSessionAsync` espera el regreso y la sesión se guarda con `setSession` (flujo implícito) o `exchangeCodeForSession` (si algún día se usa PKCE). No se usa el SDK nativo de Google porque no corre en Expo Go.
98. **Redirect con comodín `exp://**`**: en Expo Go la dirección de regreso cambia (IP, puerto o actualización), así que se permite cualquier `exp://`. Para builds propias, `stabl://**`.
99. **El botón de Google solo aparece si Google está activado** (la app consulta `/auth/v1/settings`). Así no hay un botón que falle mientras falte configurarlo.
100. **Nombre desde Google**: el trigger de registro toma `display_name`, o el primer nombre de `full_name`/`name` (máximo 40 caracteres).

### Tarjetas y MSI

101. **Los estados de cuenta no se guardan**: se calculan desde las compras y pagos (`src/lib/finance/cards.ts`), igual que el saldo. Una tarjeta es una tabla (`credit_cards`); las compras y pagos son transacciones con `card_id` y `card_kind` (`compra` o `pago`).
102. **Compra con tarjeta** = gasto `pagado` con `card_kind = 'compra'`: no resta de "en tu cuenta", sí consume el presupuesto de su categoría y cuenta en Historial y análisis. Por eso, si sale de un presupuesto, el Saldo libre de este periodo puede subir: ese dinero se debe en el periodo donde vence la tarjeta.
103. **Pago de tarjeta** = gasto `pagado` con `card_kind = 'pago'` en "Tarjetas y préstamos": sí sale de la cuenta, pero no cuenta como gasto de categoría en Historial, revisión semanal ni atajos (sería contar la compra dos veces).
104. **Una compra a MSI cuenta completa en su categoría el día de la compra** (el gasto ya ocurrió). En la tarjeta se reparte en mensualidades iguales (los centavos que sobran van en la última).
105. **Un estado deja de estar "por pagar" en cuanto registras un pago** (total, mínimo u otro). Lo que falta pasa al siguiente estado y se avisa de intereses. Un estado sin ningún pago no se arrastra: sigue en "Por pagar" como vencido hasta que lo pagues.
106. **Pago de más** = saldo a favor que se resta del siguiente estado.
107. **Fecha límite** = el primer día `dueDay` después del corte (si el día no existe se usa el último del mes; si cae el mismo día del corte, pasa al mes siguiente).
108. **"Por pagar" del periodo** incluye estados sin pagar cuya fecha límite cae en el periodo, aunque el estado siga abierto (su monto puede crecer hasta el corte).
109. **El disponible** = límite − todo lo que se debe (estados sin pagar, el abierto y las mensualidades MSI futuras).
110. **Quitar una tarjeta = desactivarla**, y solo si no debe nada. Sus movimientos se quedan en el historial.
111. **Con tarjeta se captura desde "Más opciones" en Agregar** ("¿Cómo pagaste?" y meses sin intereses). Después de guardar vuelve a "Efectivo o débito" para no cargar a la tarjeta sin querer.

### ¿Me alcanza? y proyección

112. **"¿Me alcanza?" se abre con el ícono de calculadora en el encabezado de Inicio**. Nada se guarda hasta tocar "Registrar este gasto" y elegir la categoría.
113. **Con tarjeta o a meses no toca el Saldo libre de este periodo**, salvo que el estado donde cae la compra se pague dentro del periodo (en MSI, solo la primera mensualidad).
114. **"Toca tus metas"** tiene dos niveles: si el Saldo libre quedaría negativo y hay ahorro, cuánto tendrías que tomar de tus metas; si no, si te deja menos de lo que toca apartar este periodo según los planes de las metas con fecha.
115. **Ritmo de la proyección** = gastos sueltos en efectivo/débito + lo que se pasó de los presupuestos, dividido entre los días transcurridos. No cuentan fijos, recibos, compras con tarjeta ni pagos de tarjeta (son planeados o se pagan después).
116. **"Suficientes datos"** = al menos 3 días del periodo y 3 gastos variables. Si el Saldo libre ya es ≤ 0 no se proyecta (ya hay otros avisos). El día se calcula sin floats: `ceil(saldo × días / gastado)`.
117. **La proyección es el aviso de Inicio de mayor prioridad**, después de la sugerencia de retiro de metas (un solo aviso a la vez). Sin Pro no se muestra en Inicio: se explica en "¿Me alcanza?" y en Planes.

### Gastos anuales y aguinaldo/PTU

118. **Gasto anual = tabla propia** (`annual_expenses`) con lo apartado en `annual_set_asides` (+ apartar, − usar), igual que metas. La base impide usar más de lo apartado.
119. **Por periodo** = (monto − lo apartado ANTES de este periodo) ÷ periodos que faltan hasta la fecha (incluye el actual), hacia arriba. Así apartar a medias este periodo no cambia la meta del periodo.
120. **Lo apartado sale de "en tu cuenta"** (como una meta) y **lo que falta apartar este periodo va en "Por pagar"**. Sin Pro, lo ya apartado sigue separado, pero ya no se pide apartar más.
121. **Pagar con lo apartado**: se registra el gasto por lo que realmente se pagó (editable), lo apartado regresa y la fecha pasa al año siguiente (29 feb → 28 feb). Si sobró, regresa al Saldo libre.
122. **El cierre de periodo descuenta lo apartado para gastos anuales**: no es sobrante.
123. **Quitar un gasto anual** regresa lo apartado y lo desactiva (su historial se queda).
124. **Reparto de aguinaldo/PTU**: se ofrece al guardar un ingreso con esa etiqueta. Cada parte se aparta en una meta: deudas → "Para tarjetas y deudas", colchón → "Colchón", metas → la meta elegida (o "Mis metas" si no hay). "Gusto" se queda libre. Las metas se reutilizan si ya existen.
125. **Porcentajes en pasos de 5%**; nunca suman más de 100%. Lo no asignado y los centavos de redondeo se quedan libres.

### Metas ilimitadas y análisis

126. **Límite gratis = metas activas** (no archivadas), leído de `FREE_LIMITS.maxActiveGoals` (era 2; desde el 24/12/2026 es 1). Al llegar al límite el botón "Nueva" lleva a Planes y la pantalla de nueva meta muestra el bloqueo. Las metas que ya existen nunca se bloquean; el reparto (Pro) puede crear metas.
127. **Análisis desde Historial** (botón "Análisis"), en una pantalla propia.
128. **Gasto = gasto de categoría pagado**: cuentan las compras con tarjeta, no el pago de la tarjeta (no se cuenta doble).
129. **Tendencia de 6 meses por mes de calendario** (no por periodo), para que quincenal y mensual se lean igual. El promedio usa solo los meses con gasto y se redondea a pesos.
130. **Comparación justa**: esta quincena/mes hasta hoy contra los mismos primeros días del periodo anterior.
131. **"Lo que más cambió"** = las 3 categorías con mayor cambio en pesos (subida o bajada) en esa comparación.
132. **Predicción de recibos** reutiliza el estimado de recibos variables: mismo bimestre del año pasado → últimos 3 recibos → monto capturado, y dice de dónde salió.
133. **Gráficas propias con react-native-svg** (ya instalada, funciona en Expo Go): una serie, un tono (el azul de enlaces), el mes resaltado en fuerte; al tocar una barra se ve su monto.

### Multimoneda

134. **`amount` siempre en centavos de peso**: lo que se captura en USD/EUR se convierte al guardar. Así todos los totales, el Saldo libre y el historial siguen igual y nunca se recalculan.
135. **Tipo de cambio como entero** en millonésimas (`fx_rate_micro`), conversión con BigInt y redondeo al centavo (mitad lejos de cero). Rango válido 0–500 pesos por unidad.
136. **Se guarda el tipo de cambio usado en cada movimiento**. Editarlo después cambia solo ese movimiento (y su monto en pesos).
137. **Banxico**: series SIE `SF43718` (FIX dólar) y `SF46410` (euro), endpoint `/datos/oportuno`, header `Bmx-Token`. Se guarda el dato más reciente válido de cada serie ("N/E" se ignora). La serie del euro `SF46410` la revisé el 24/12/2026 en el catálogo oficial de series (https://www.banxico.org.mx/SieAPIRest/service/v1/doc/catalogoSeries), donde aparece como "Euro.". Falta probarla con el token real.
138. **La lectura de Banxico vive en `supabase/functions/_shared/banxico.ts`** sin dependencias, para que la Edge Function (Deno) y la app usen y prueben el mismo código.
139. **`exchange_rates` es de solo lectura para la app** (RLS); escribe la función con la llave de servicio. El token va en los secretos de Supabase.
140. **Sin tipo de cambio guardado se escribe a mano**: la función Pro funciona aunque aún no esté el token.
141. **Los atajos se ocultan al capturar en otra moneda** (sus montos son en pesos).
142. **La función se programa desde el panel (Integrations → Cron)** y no con una migración, para no poner llaves en SQL.

### Exportar y personalización

143. **PDF con expo-print** (incluido en Expo Go): HTML propio, una hoja de resumen (ingresos, gastos, a metas, diferencia, gastos por categoría) y la lista de movimientos. Se comparte con expo-sharing.
144. **"Resumen del mes" = mes de calendario**, aunque el usuario cobre por quincena: es lo que se espera al compartir o archivar.
145. **Excel real (.xlsx) sin librerías**: un zip sin compresión con SpreadsheetML (probado con CRC32 y leído con openpyxl). Montos como número en pesos con formato de moneda y fechas como fecha de Excel, para que se puedan sumar y filtrar. Columnas de moneda original y tipo de cambio.
146. **Excel de un mes o de todo**. El CSV de Ajustes sigue gratis (tus datos siempre son tuyos); lo Pro es el PDF y el Excel con formato.
147. **4 temas**: Celeste (identidad, default), Menta, Lavanda y Durazno. Solo cambia el acento (botones, encabezado, enlaces); fondos, textos y colores de estado no cambian. Contraste verificado (texto oscuro sobre acento ≥ 6.7:1, enlaces ≥ 5.9:1).
148. **Sin Pro la app se ve celeste**, pero se recuerda el tema elegido por si vuelve a Pro.
149. **Íconos**: gratis, 12 íconos al crear una categoría (como antes). Con Pro, 56 íconos y cambiar el de cualquier categoría (incluidas las del sistema).
150. **Plan gratis: 1 meta activa** (antes 2). Las metas que un usuario ya tenga nunca se bloquean: el límite solo impide crear una nueva mientras haya 1 o más activas. El texto se escribe en singular o plural según el número (`freeGoalsLabel`).

## Paquete 3

151. **Series de Banxico confirmadas con la API real** (24/12/2026): `SF43718` es el FIX del dólar y `SF46410` el euro. El euro guardado (21.2237) es igual al que publica Banxico ese día, así que no hubo que corregir nada.
152. **Cron con pg_cron en una migración**, no a mano en el panel, para que quede en el repositorio. Corre lunes a viernes a las 20:00 UTC (14:00 de CDMX), dos horas después de que Banxico publica el FIX. Llama a la función con `pg_net`.
153. **La URL del proyecto y la llave pública para el cron viven en Supabase Vault** (`project_url`, `banxico_cron_key`), no en la migración. Sin esos secretos (por ejemplo en la base local), el trabajo no hace nada.
154. **Modo sin internet = caché guardado + cola de cambios**, con AsyncStorage (ya instalado; funciona en Expo Go y web) y NetInfo. No se usó expo-sqlite: la app ya lee todo con TanStack Query, así que guardar ese caché en el celular (`PersistQueryClientProvider`) da "al abrir sin internet se ven los últimos datos" sin reescribir las pantallas.
155. **Cola de cambios (`src/features/offline/outbox.ts`)**: cada cambio (alta, edición, borrado) se guarda en el celular con la hora en que se hizo y se sube en orden al volver la conexión. Se detiene en el primer error de red y reintenta después: al volver la conexión, al abrir la app y cada minuto. Si la base rechaza un cambio (permisos, datos inválidos), se quita de la cola y se avisa con "1 cambio no se guardó".
156. **Ids generados en el celular** (`expo-crypto` `randomUUID`) para movimientos y abonos a metas. El alta se sube con `on conflict (id) do nothing`, así que reintentar nunca duplica.
157. **Gana el cambio más reciente** (migración `20261224000002_ultimo_cambio_gana.sql`): la app manda en `updated_at` la hora del cambio. Si en la base ya hay uno más nuevo, el viejo se ignora. Una hora en el futuro (reloj adelantado) se recorta a la del servidor. Un borrado siempre gana: si la fila ya no existe, el cambio no hace nada.
158. **Lo que funciona sin internet**: registrar gasto o ingreso (también desde ¿Me alcanza?), editar, marcar pagado o pendiente, descartar, borrar, ajustar saldo y apartar o retirar de metas. **Lo que necesita internet**: configurar (gastos fijos, categorías, tarjetas, gastos anuales, metas nuevas), el cierre de quincena, exportar y cambiar el plan. Al intentarlo sin conexión muestran su error normal.
159. **Lo pendiente se ve en todos lados**: se aplica al momento sobre lo guardado y también encima de lo que llega de la base mientras no se suba. Al subir se vuelve a leer todo.
160. **Junta cambios antes de subir**: registrar y luego editar sin internet se sube como un solo registro; registrar y borrar no sube nada. Nunca se junta con el cambio que se está subiendo en ese momento.
161. **Aviso arriba**: una franja delgada en la zona de la hora ("Sin conexión · 3 por subir", "Sincronizando…") que empuja el contenido en lugar de taparlo. No hay alertas que bloqueen.
162. **"Hay internet" = responde nuestro Supabase** (`/auth/v1/health`, cualquier respuesta menor a 500), no un servidor de terceros. En web se usan los eventos `online`/`offline` del navegador.
163. **Lo guardado dura 20 días** (`gcTime` y `maxAge`). No puede pasar de ~24 días: `gcTime` usa `setTimeout` y un valor mayor se dispara al instante y borraría todo lo restaurado (hay una prueba para eso).
164. **Al cerrar sesión se borran la cola y el caché del celular**, porque eran de esa cuenta. Si hay cambios sin subir, el aviso de "Cerrar sesión" lo dice antes.
165. **Primera vez sin internet** (todavía sin nada guardado): "Sin conexión. Conéctate una vez para traer tus datos." en lugar de un error o del onboarding.
166. **Límite conocido**: si cambia la quincena sin internet, lo registrado queda en la última quincena guardada hasta que la app se conecte y cree la nueva. Es raro (hay que estar sin conexión justo en el cambio) y el monto no se pierde.
167. **Búsqueda en Historial**: la barra está arriba del Historial y, al escribir o filtrar, los resultados reemplazan la vista de la quincena. Busca en los movimientos guardados de los últimos 13 meses (la misma lista que ya se guarda en el celular), así que funciona sin internet.
168. **Solo movimientos hechos** (pagados) y ajustes de saldo. Lo pendiente vive en "Por pagar" y lo descartado no cuenta.
169. **Tipos**: "Gastos" = gastos del día a día y presupuestos; "Pagos" = gastos fijos, recibos y pagos de tarjeta; "Ingresos". Un ajuste de saldo no es de ningún tipo (sale solo sin filtro de tipo).
170. **El texto se busca sin acentos ni mayúsculas** en el nombre, la nota y la categoría. Con varias palabras, deben aparecer todas.
171. **Total = ingresos menos gastos y pagos**, con signo (+$ / −$), en pesos (los movimientos en USD/EUR cuentan con su monto en pesos).
172. **Fecha**: "Esta quincena", "Este mes" o "Rango" con dos fechas escritas dd/mm/aaaa (no hay selector de fecha en Expo Go sin agregar librerías). Un rango al revés se corrige solo.
173. **Las compras con tarjeta hechas sin internet** también se ven en Tarjetas antes de subir.
174. **Alertas de presupuesto al 80% y al 100%** ("Súper: llevas 80%", "Súper: ya usaste todo"). El porcentaje se calcula con centavos enteros, redondeado hacia abajo (79.99% todavía no avisa). Si un gasto lleva el presupuesto de golpe al 100%, solo sale "ya usaste todo" y el 80% se da por mandado.
175. **Una sola vez por presupuesto y periodo**: se guarda en el celular qué alertas ya salieron (claves `inicio-del-periodo:presupuesto:80|100`). Una alerta cuenta como mandada cuando llega la hora de su notificación; si se reprograma antes, sigue pendiente. En un periodo nuevo se empieza de cero.
176. **Máximo 1 notificación al día**: la alerta sale en cuanto pasa (1 minuto después) si hoy todavía no hubo aviso. Si ya hubo, o si son más de las 10 pm, se junta con la notificación de mañana a las 9:00. Prioridad dentro del aviso: vencimientos primero, luego presupuestos, luego lo demás. También se corrigió que, si el aviso de hoy ya había salido, al reprogramar podía salir otro en la tarde.
177. **Las notificaciones se programan con los datos guardados en el celular** (incluidos los cambios sin subir), no con una consulta a Supabase: funcionan sin internet.
178. **En la app**: la barra cambia a ámbar al 80% (con "Llevas 85% · quedan $X") y a coral (el rojo suave del diseño) al 100% ("Ya usaste todo" o "Te pasaste por $X"), siempre con ícono y texto. Al guardar un gasto que cruza el 80% o el 100% aparece el aviso debajo de "Guardado".
179. **Ajustes → Notificaciones → "Alertas de presupuesto"** apaga las notificaciones y el aviso al guardar (los colores de la barra se quedan, porque muestran cómo vas).
180. **Publicar en EAS**: `eas update` fallaba casi siempre con "dist/metadata.json ENOENT" (su exportación interna dejaba `dist` vacía). Ahora `npm run publicar` exporta iOS y Android con `expo export` y luego sube con `eas update --skip-bundler`. Las variables públicas del `.env` son las mismas que las del entorno "preview" de EAS (verificado comparando huellas, sin mostrar los valores).
181. **Préstamos: dónde viven.** Gastos → Organizar → "Préstamos", y en Inicio aparece una fila "Te deben / Debes" solo cuando hay algo pendiente. La barra inferior no cambia.
182. **Préstamos en el Saldo libre.** Prestar saca dinero de "En tu cuenta" y cobrar lo regresa. Que te presten lo mete y abonar lo saca. Nunca es gasto ni ingreso: no aparece en presupuestos, análisis ni Historial. Cada movimiento cuenta en el periodo donde pasó (el préstamo en el periodo en que se registró, y cada abono en el suyo).
183. **"Me prestaron" en "Por pagar".** Lo que falta de un préstamo con fecha de pago hasta el fin del periodo actual (incluido lo vencido) cuenta en "Por pagar". Así el dinero prestado no infla el Saldo libre. Sin fecha, no se compromete. Al cerrar un periodo solo cuenta el dinero que movieron los préstamos; lo que se debe no se resta del sobrante porque ya cuenta en "Por pagar" del periodo donde vence (si no, contaría dos veces).
184. **Fecha del préstamo**: hoy, ayer o antier, dentro del periodo actual (igual que al agregar un gasto). Fecha de pago con atajos: Sin fecha, 1 semana, 15 días, 1 mes u Otra (dd/mm/aaaa). Cada abono lleva la fecha de hoy.
185. **Abonos**: la base no deja abonar más de lo que falta (trigger). La app avisa antes con "Es más de lo que falta.". "Me pagó todo" / "Pagué todo" registra exactamente lo que falta.
186. **Persona**: texto libre (no contactos). La lista agrupa por nombre sin importar mayúsculas ni espacios, y primero va quien tiene saldo.
187. **Recordatorio** el día de la fecha de pago, sin montos ("Hoy toca pagarle a Mamá.", "Hoy Juan quedó de pagarte."), dentro del aviso único del día. Prioridad: vencimientos, luego préstamos, luego presupuestos.
188. **Sin internet**: préstamos y abonos pasan por la cola de cambios con id creado en el celular. Si los dos se editan, gana el cambio más reciente (trigger en `loans`). Borrar un préstamo borra sus abonos en la base.
189. **Compartidos: el modelo.** Lo que pagas por el grupo sale de "En tu cuenta" (como prestar). Tu parte de cada gasto cuenta en el presupuesto de su categoría, aunque otro haya pagado. Lo que debes en tus grupos va en "Por pagar"; lo que te deben, en "Te deben" (Inicio suma préstamos y grupos). Liquidar mueve dinero: pagar sale de tu cuenta y cobrar entra. Así el Saldo libre siempre cuadra (probado con los cuatro casos: pagué yo, pagó otro, me liquidan, liquido).
190. **"Te deben" no cuenta en el Saldo libre** (igual que con los préstamos): es dinero que aún no tienes. Si alguien te debe y luego paga un gasto donde tú tienes parte, se compensa en el saldo del grupo y el Saldo libre no cambia (cobrarás menos).
191. **Lo que debes se calcula por grupo**: una deuda en un grupo no se compensa con lo que te deben en otro. Dentro del grupo, las deudas se simplifican (quien más debe le paga a quien más le deben; A→B→C se vuelve A→C).
192. **Categorías**: cada persona tiene sus propias categorías, así que el gasto compartido guarda el *slug* de la categoría (súper, comida_fuera…) y cada quien lo cruza con la suya. Las categorías personalizadas sin slug no aparecen al registrar un gasto compartido. Tu parte no aparece en Historial ni en Análisis (no es una transacción tuya); sí cuenta en presupuestos.
193. **Periodos**: el gasto y la liquidación cuentan en el periodo de su fecha (los otros no comparten tus periodos). Al cerrar un periodo solo cuenta lo que movió la cuenta; lo que debes sigue en "Por pagar" del periodo siguiente.
194. **Crear y entrar a un grupo necesita internet** (genera el código en la base). Gastos y liquidaciones van a la cola sin internet; si los dos editan el mismo gasto, gana el cambio más reciente. Borrar un gasto o un pago lo borra para todos.
195. **Invitación**: código de 8 letras y números sin 0/O/1/I, mostrado como ABCD-2345, y un link (`Linking.createURL`) que abre "Entrar a un grupo" con el código puesto. En Expo Go el link solo funciona con la app abierta en el mismo proyecto; el código funciona siempre. Al entrar se copia tu nombre del perfil para que los demás te vean.
196. **Plan**: gratis tiene 1 grupo activo (creado o al que entraste) y partes iguales; Pro tiene grupos ilimitados, partes por monto o porcentaje (en Gratis se ven con candado) y el historial completo con resumen (Gratis ve los últimos 5 movimientos). Los grupos que ya tienes nunca se bloquean; desarchivar cuenta como uno activo más.
197. **Salir del grupo** solo cuando quedas a mano. Archivar lo oculta para todos y se puede deshacer. Si alguien borra su cuenta, sale de sus grupos y sus gastos se quedan (pueden borrarse a mano).
198. **Tiempo real**: la app escucha los cambios de gastos, liquidaciones y miembros (Supabase Realtime respeta RLS) solo si tienes grupos, y vuelve a pedir los datos.
199. **RLS**: cada persona solo ve los grupos donde es miembro (función `private.is_group_member`). No se puede crear un grupo ni meterse como miembro a mano, solo con las funciones `create_shared_group` y `join_shared_group`. La base revisa que quien pagó y cada parte sean del grupo y que las partes sumen el total. Las pruebas de integración lo demuestran con tres cuentas (miembro, miembro, extraño).
200. **Guía de la primera vez**: se oscurece la pantalla y se deja ver lo que se señala (se mide con `measureInWindow`), con una tarjeta abajo o arriba. Si el elemento no está a la vista, la tarjeta va al centro. Pasos: Inicio 3, Historial 2, Metas 2, Gastos 2, Registro rápido 3. Aparece 0.7 s después de que la pantalla cargó, para medir bien.
201. **"Una sola vez" por celular**: lo visto se guarda en el celular (`stabl.guides.v1`), no en la cuenta. En un celular nuevo se vuelven a ver; es lo esperado para una guía de uso. "Saltar" también cuenta como vista. Ajustes → "Ver guías otra vez" borra lo visto.
202. **Con "Reducir movimiento"** la guía aparece sin animación. La tarjeta es un diálogo modal para VoiceOver, con el título como encabezado, y "Saltar" y "Siguiente" miden al menos 44 pt.
203. El título de ejemplo del megaprompt ("Lo que tienes y lo que falta pagar") tiene 8 palabras; la prueba de "textos cortos" permite hasta 8.
204. **Guía de Pro**: pantalla completa con un paso por función (10, en el orden del megaprompt). Cada paso tiene ícono, título, una frase y "Probar", que reemplaza la guía por la pantalla de esa función. Lleva "Atrás", "Siguiente" y "Salir" (siempre visible). "Temas" lleva a Categorías (íconos); los colores están en Ajustes. "Multimoneda" lleva a Agregar, donde se elige USD o EUR.
205. **Cuándo se abre**: siempre que el plan pasa de Gratis a Pro durante el uso (hoy con "Simular Pro"). Al abrir la app ya siendo Pro, solo si nunca se vio (para quien pague en el futuro y reinstale). Se vuelve a ver desde Ajustes → "Tu plan Pro" → "Ver guía de Pro".
206. La frase de "Metas ilimitadas" en planConfig dice el límite del plan gratis. Para la guía se usa una frase propia que dice para qué sirve.
207. **Montos en VoiceOver**: con cifras y las palabras "mil" y "millones" ("3 mil 423 pesos"), no todo con letras: el lector dice bien los números y así suena natural. Si los montos están ocultos, dice "monto oculto".
208. **Contraste AA probado con una prueba** sobre la paleta (4 temas × claro/oscuro): texto ≥ 4.5:1, bordes de campos ≥ 3:1. Las barras de progreso no llegan a 3:1 contra su riel en todos los temas, pero siempre van con el monto o el porcentaje en texto (no son la única señal).
209. **Letra grande**: los montos se encogen para caber en una línea (no se parten los números). Los textos bajan hasta 2 líneas o más. Las pestañas van una debajo de otra desde 135% de tamaño de letra.
210. **Reducir movimiento**: las transiciones de pantalla usan fundido en lugar de deslizar, y los avisos aparecen sin animación.
211. **Sentry sin plugin ni source maps**: se instala `@sentry/react-native` y se inicia solo con DSN. No se agrega el plugin de app.json (solo sirve para subir source maps y necesita token y organización). En Expo Go el SDK detecta el entorno y funciona en modo JS.
212. **Limpieza de reportes**: además de `sendDefaultPii: false`, se quitan usuario, extra, request, migas de consola y datos de migas, y se tachan montos y correos en los textos. Los nombres no se pueden detectar en texto libre, así que se quitan las fuentes que los traen.
213. **ErrorBoundary en la raíz**: si una pantalla truena, se muestra "Algo salió mal · Reintentar" y se reporta a Sentry (si hay DSN).
214. **offline_sync solo cuando de verdad hubo espera**: todos los guardados pasan por la cola, así que el evento solo sale si había cambios guardados sin internet (no en cada guardado con conexión). Manda conteos, no montos.
215. **search_used una vez por búsqueda**: se manda 1.5 s después del último cambio, con qué tipo de filtros se usaron (sí/no y cuántos). Nunca el texto ni los montos del filtro. La propiedad se llama `range` porque el filtro de privacidad borra cualquier clave con "amount".
216. **budget_alert**: se manda cuando el aviso aparece en la app al guardar un gasto (80% o 100%). Las notificaciones locales no mandan eventos (corren con la app cerrada).
