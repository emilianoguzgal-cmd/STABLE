Vas a agregar un nuevo paquete de funciones a STABL. La versión gratis y las funciones Pro ya funcionan. Antes de empezar lee STABL_megaprompt.md, STABL_megaprompt_pro.md, docs/DECISIONES.md y docs/PROGRESS.md para entender la app y lo que ya se decidió.

Trabaja de forma autónoma por secciones y no te detengas. Cuando algo no esté definido, toma la decisión más razonable, anótala en docs/DECISIONES.md y sigue. Si una parte necesita algo de mí (una llave o una cuenta), deja el código listo, anota en docs/PROGRESS.md exactamente qué tengo que hacer y sigue con la siguiente sección.

# CONTEXTO
- Todo se prueba en Expo Go (iPhone). Usa solo librerías que funcionen en Expo Go.
- Las actualizaciones se publican con EAS Update en la rama "preview". No agregues "runtimeVersion".
- La base de datos está en Supabase en la nube. Todo cambio de base va en migraciones, con RLS en cada tabla nueva.
- Plan gratis vs Pro: usa el sistema de planes que ya existe (planConfig.ts, usePlan, "Simular Pro").
- Diseño: el mismo de la app. Limpio, sin contaminación visual, la barra inferior como está. Textos cortos como los de Nu o BBVA (1 a 3 palabras en etiquetas), palabras de uso diario (saldo, vencido, domiciliado, recargo, ingresos y gastos están bien) y nada de frases largas o "de IA".

# 0. AJUSTES RÁPIDOS
- Plan gratis: máximo 1 meta activa (en planConfig.ts). Las metas que un usuario ya tenga nunca se bloquean. Actualiza la pantalla de Planes y las pruebas. (Si ya está hecho, solo verifícalo.)
- Multimoneda con Banxico: el token ya está guardado en los secretos de Supabase con el nombre BANXICO_TOKEN. Nunca lo leas en voz alta, lo copies al código ni lo muestres en la terminal. Haz esto:
  1. Sube la función: npx supabase functions deploy banxico-fx.
  2. Pruébala contra la API real de Banxico.
  3. Verifica en el catálogo de series de Banxico que la serie del dólar (FIX) y la del euro sean las correctas. La del euro se escribió de memoria (SF46410): si está mal, corrígela, vuelve a subir la función y anótalo en docs/DECISIONES.md.
  4. Programa el trabajo diario (de lunes a viernes por la tarde, después de que Banxico publica) con pg_cron o Integrations → Cron de Supabase.
  5. Confirma que ya hay tipos de cambio del dólar y del euro guardados en la tabla, con valores razonables (alrededor de 17 a 23 pesos).
  Si algo de esto necesita que yo haga algo en el panel de Supabase, dime exactamente qué y sigue con lo demás.

# 1. MODO SIN INTERNET (obligatorio, hazlo primero)
Todo lo demás se construye encima de esto.
- El usuario puede registrar, editar, marcar pagado y borrar sin conexión. Todo se guarda en el celular y se sube solo cuando vuelve el internet.
- Al abrir la app sin internet se ven los últimos datos guardados, nunca una pantalla vacía o un error.
- Cada registro nuevo lleva un id generado en el celular, para que reintentar nunca duplique nada.
- Si el mismo dato se cambió en dos lugares, gana el cambio más reciente (por fecha de actualización). Anota la decisión.
- Aviso discreto arriba: "Sin conexión" mientras no hay internet, y "Sincronizando…" al volver. Nada de alertas que bloqueen.
- Usa librerías compatibles con Expo Go (por ejemplo expo-sqlite o AsyncStorage y @react-native-community/netinfo).
- Pruebas: registrar 5 gastos sin conexión, volver a tener internet y confirmar que se suben una sola vez y que el Saldo libre cuadra.
- Gratis.

# 2. BUSCAR Y FILTRAR EN HISTORIAL (gratis)
- Barra de búsqueda en Historial: busca por nombre, nota y categoría.
- Filtros: categoría, tipo (gasto, ingreso, pago), fecha (esta quincena, mes, rango), monto (mínimo y máximo), tarjeta y moneda.
- Arriba de los resultados: cuántos movimientos y el total en pesos.
- Los filtros activos se ven como chips que se quitan con un toque.
- Funciona sin internet.

# 3. ALERTAS DE PRESUPUESTO (gratis)
- Aviso cuando un presupuesto llega al 80% y al 100%: "Súper: llevas 80%" y "Súper: ya usaste todo".
- Dentro de la app: la barra del presupuesto cambia a ámbar al 80% y a rojo suave al 100%.
- Notificación local, respetando la regla de máximo 1 notificación al día (prioridad: vencimientos primero, luego presupuestos).
- Cada alerta se manda una sola vez por presupuesto y periodo.
- En Ajustes se pueden apagar.

# 4. PRÉSTAMOS PERSONALES (gratis)
Reglas (montos en centavos):
- Dos tipos: "Le presté" y "Me prestaron". Campos: persona, monto, fecha, fecha esperada de pago (opcional) y nota.
- "Le presté $500 a Juan": sale de "En tu cuenta" (el dinero ya no lo tienes) y aparece en "Te deben $500". No cuenta como gasto en presupuestos ni en análisis.
- Cuando Juan paga (todo o un abono), regresa a "En tu cuenta" y baja "Te deben". No cuenta como ingreso en el análisis.
- "Me prestaron $300": entra a "En tu cuenta" y aparece en "Debes $300". No cuenta como ingreso.
- Si "Me prestaron" tiene fecha de pago dentro del periodo actual, cuenta en "Por pagar". Al pagar, sale de "En tu cuenta".
- Abonos parciales en los dos tipos.
- Recordatorio en la fecha esperada (dentro del límite de 1 notificación al día).
- Sección "Préstamos" con dos totales: "Te deben" y "Debes", y la lista por persona.
- Casos de prueba: prestar $500 con $6,000 en cuenta deja $5,500 y "Te deben $500"; un abono de $200 deja $5,700 y "Te deben $300"; el Saldo libre siempre cuadra.

# 5. FINANZAS COMPARTIDAS
- Grupo (casa, viaje, pareja) con 2 o más personas con cuenta en STABL. Se invita con un link o un código.
- Registrar un gasto compartido: quién pagó y cómo se divide. La app calcula quién debe a quién y lo simplifica ("Juan te debe $450").
- Liquidar: marcar que alguien pagó su parte.
- Solo tu parte cuenta en tus presupuestos y tu Saldo libre. Si tú pagaste todo, lo que te deben aparece en "Te deben".
- Los cambios se ven en tiempo real (Supabase Realtime) y funcionan con el modo sin internet.
- Seguridad: cada persona solo ve los grupos donde es miembro. Pruebas de RLS que lo demuestren.
- Gratis: 1 grupo activo y dividir en partes iguales. Pro: grupos ilimitados, partes desiguales (por monto o porcentaje) e historial y resumen del grupo.

# 6. GUÍA DE LA PRIMERA VEZ (gratis)
- Al entrar por primera vez a cada pantalla (Inicio, Historial, Metas, Gastos, registro rápido), una guía corta paso a paso que señala lo importante con 2 a 4 pasos: por ejemplo, en Inicio "Esto es lo que puedes gastar", "Lo que tienes y lo que falta pagar", "Toca aquí para registrar".
- Botones "Siguiente" y "Saltar". Cada guía aparece una sola vez.
- En Ajustes: "Ver guías otra vez".
- Textos muy cortos, con el mismo tono de la app.

# 7. GUÍA DE PRO
- Cuando el usuario se vuelve Pro (hoy con "Simular Pro"; después, al pagar), se abre una guía paso a paso de bienvenida a Pro.
- Un paso por función: tarjetas y MSI, ¿Me alcanza?, gastos anuales, aguinaldo/PTU, metas ilimitadas, análisis, multimoneda, exportar, temas y finanzas compartidas Pro. Cada paso dice para qué sirve en una frase y tiene un botón "Probar" que lleva directo a esa pantalla.
- Se puede salir en cualquier momento y volver a verla desde Ajustes → "Tu plan Pro".

# 8. ACCESIBILIDAD (revisa TODA la app, incluidas las secciones nuevas)
- Respeta el tamaño de letra del celular (Dynamic Type). Con letra grande nada se corta ni se encima: los textos bajan de renglón y las tarjetas crecen.
- VoiceOver: todos los botones, íconos y montos tienen etiqueta. Los montos se leen bien ("3 mil 423 pesos") y las gráficas tienen una descripción en texto.
- Contraste suficiente (WCAG AA) en todos los temas y en modo claro y oscuro.
- Todo lo que se toca mide al menos 44 x 44 puntos.
- Respeta "Reducir movimiento" del celular.
- El color nunca es la única señal: siempre con signo, ícono o texto.
- Al terminar, dame la lista de lo que corregiste por pantalla.

# 9. ANALÍTICA Y ERRORES
- PostHog ya está programado: agrega eventos para lo nuevo (offline_sync, search_used, budget_alert, loan_created, group_created, guide_completed, pro_guide_completed). Sin montos ni datos personales. Si no hay llave en el entorno, no manda nada y la app funciona igual. Dime dónde pongo la llave.
- Sentry (plan gratis) para avisarnos cuando la app falla: con @sentry/react-native, sin montos, nombres ni correos en los reportes. Si no hay DSN, la app funciona igual. Dime cómo crear la cuenta y dónde poner el DSN.

# FUERA DE ESTE PROMPT (no lo construyas)
Cobro real con RevenueCat, login con Apple, widget, publicar en tiendas, varias cuentas, tandas, foto del ticket.

# CÓMO TRABAJAR
Orden: 0, 1, 2, 3, 4, 5, 6, 7, 8, 9. No pases a la siguiente hasta que la actual esté verde.
- Antes de cada sección escribe las pruebas de la lógica y después impleméntala. Las pantallas no calculan dinero.
- Todo lo nuevo debe funcionar sin internet (sección 1).
- Al terminar cada sección: typecheck, lint y test; commit y push; publica una actualización con EAS Update en la rama preview; y actualiza docs/PROGRESS.md.
- Antes de empezar revisa que haya al menos 3 GB libres; si no, libera cachés sin borrar nada del proyecto.
- Nunca escribas llaves en el código ni montos en console.log.
- Si te atoras más de 3 intentos, documéntalo en docs/PROGRESS.md y sigue con la siguiente sección.
- Vuelve a leer este archivo al empezar cada sección.

# AL TERMINAR
Dame un reporte sección por sección: qué funciona, qué no, las decisiones que tomaste, el resultado de las pruebas, qué tengo que hacer yo (llaves de PostHog y Sentry), si la función de Banxico ya guarda los tipos de cambio y cómo probar cada cosa en Expo Go.
