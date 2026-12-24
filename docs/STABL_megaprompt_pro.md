Vas a construir las funciones Pro (de paga) de STABL. La versión gratis ya funciona. Lee STABL_megaprompt.md, docs/DECISIONES.md y docs/PROGRESS.md antes de empezar para entender la app y las decisiones ya tomadas.

Trabaja de forma autónoma por fases. Cuando algo no esté definido, toma la decisión más razonable, anótala en docs/DECISIONES.md y sigue. Solo detente si necesitas algo que yo tenga que hacer (cuentas, llaves).

# CONTEXTO IMPORTANTE
- Mi socio y yo tenemos iPhone y todavía NO tenemos cuenta de Apple Developer ni de RevenueCat. Todo debe funcionar y probarse en Expo Go.
- Por eso NO conectes pagos reales todavía. Construye un sistema de planes listo para conectar RevenueCat después cambiando solo la fuente del plan.
- Las actualizaciones se publican con EAS Update (rama "preview") y las abrimos en Expo Go. No agregues "runtimeVersion" a app.json.
- La base de datos está en Supabase en la nube. Todo cambio de base va en migraciones, con RLS.

# 1. SISTEMA DE PLANES (hazlo primero)
- Módulo lib/plan.ts con usePlan() que devuelve "free" o "pro".
- Un solo archivo de configuración con los límites del plan gratis (por ahora: máximo 2 metas activas; todo lo de las secciones 3 a 8 es Pro). Que cambiar un límite sea cambiar un número.
- En Ajustes, un interruptor "Simular Pro" visible solo en desarrollo y en la rama preview, para que podamos probar las dos versiones.
- Componente reutilizable para funciones bloqueadas: muestra qué hace la función y un botón "Conocer Pro", sin molestar ni bloquear lo gratis.
- Pantalla de planes (Gratis vs Pro) con precio $59 al mes o $499 al año y prueba de 14 días. El botón de suscribirse por ahora dice "Próximamente".
- Deja documentado en docs/PRO.md cómo conectar RevenueCat después (qué archivo cambiar y qué falta).

# 2. LOGIN CON GOOGLE (gratis)
- Con Supabase Auth (OAuth) de forma que funcione en Expo Go.
- Guíame paso a paso en lo que yo tengo que hacer en Google Cloud y en Supabase. No me pidas llaves por el chat; dime dónde ponerlas.

# 3. TARJETAS DE CRÉDITO Y MSI (Pro, la más importante)
Reglas (no te equivoques aquí; montos en centavos):
- Tarjeta: nombre, banco, día de corte, día límite de pago, límite de crédito opcional.
- Una compra con tarjeta NO resta de "en tu cuenta" ese día, pero SÍ cuenta en los presupuestos de su categoría (el gasto ya ocurrió).
- Ciclo: si el día de la compra es menor o igual al día de corte, entra en el estado de cuenta que corta ese mes; si es mayor, en el del mes siguiente. Si el día no existe en el mes, usa el último día.
- Estado de cuenta = compras del ciclo + mensualidades MSI que caen en ese ciclo + saldo que quedó del estado anterior.
- El pago de la tarjeta aparece en "por pagar" del periodo donde cae su fecha límite, por el total del estado.
- Al pagar la tarjeta, el usuario elige: total, mínimo (captura el monto) u otro monto. Si paga menos del total, lo que falta pasa al siguiente estado y se muestra un aviso de que habrá intereses. No calcules intereses: el usuario puede registrar el interés real como gasto en "Recargos e intereses".
- MSI: una compra a N meses crea N mensualidades iguales (los centavos que sobren van en la última). La primera cae en el estado del ciclo de la compra.
- Vista "MSI activos": cuánto pagas al mes en total, por tarjeta, y cuántos meses faltan.
Casos de prueba obligatorios (corte día 10, límite día 30):
- Compra de $1,000 el 5 dic → estado que corta el 10 dic, se paga el 30 dic.
- Compra de $500 el 12 dic → estado del 10 ene, se paga el 30 ene.
- TV de $9,000 a 12 MSI comprada el 5 dic → $750 en cada estado del 10 dic al 10 nov.
- Con las dos primeras más la TV: estado del 10 dic = $1,750; estado del 10 ene = $500 + $750 = $1,250.
- Pago de $1,000 sobre un estado de $1,750 → $750 pasan al siguiente estado y aparece el aviso de intereses.

# 4. "¿ME ALCANZA?" Y PROYECCIÓN (Pro)
- ¿Me alcanza?: el usuario escribe un monto (y opcionalmente si es con tarjeta o a MSI) y ve cómo queda su Saldo libre, si toca sus metas y, si es a MSI, cuánto sube su pago de los próximos meses. No guarda nada si no lo confirma.
- Proyección: con el ritmo de gasto variable del periodo actual, avisa si el Saldo libre llegaría a cero antes de que termine el periodo ("a este ritmo te quedas sin dinero el día 27"). Si no hay suficientes datos, no muestres nada.

# 5. GASTOS ANUALES Y AGUINALDO/PTU (Pro)
- Gasto anual (predial, seguro, refrendo): monto y fecha. La app calcula cuánto apartar por periodo: lo que falta / periodos que faltan hasta la fecha, redondeado hacia arriba. Ese apartado cuenta en "por pagar". Al llegar la fecha se paga con lo apartado.
- Aguinaldo y PTU: cuando entra un ingreso extra con esa etiqueta, propone un reparto editable (por defecto 40% tarjetas o deudas, 30% metas, 20% colchón, 10% gusto) y con un toque crea los apartados.

# 6. METAS ILIMITADAS Y ANÁLISIS AVANZADO (Pro)
- Gratis: máximo 2 metas activas (desde la configuración del plan). Pro: ilimitadas.
- Análisis: tendencia de los últimos 6 meses por categoría, comparación contra el mismo periodo anterior, las 3 categorías que más cambiaron y la predicción de recibos variables por temporada. Todo con palabras simples y gráficas limpias.

# 7. MULTIMONEDA (Pro)
- Moneda base MXN. Un gasto o ingreso puede capturarse en USD o EUR.
- Se guarda el monto original, la moneda y el tipo de cambio del día. Los totales siempre en MXN. El usuario puede editar el tipo de cambio si su banco le cobró otro. Nunca recalcules el historial.
- El tipo de cambio sale de la API SIE de Banxico (FIX dólar y euro) con una Edge Function diaria que lo guarda en una tabla. El token de Banxico va en los secretos de Supabase, nunca en la app. Dime cómo sacar el token (es gratis) y dónde ponerlo.

# 8. EXPORTAR Y PERSONALIZACIÓN (Pro)
- Exportar el resumen del mes a PDF y los movimientos a Excel, para compartir desde el celular.
- 3 o 4 temas de color (respetando la identidad celeste como principal) y elegir íconos de categoría.

# FUERA DE ESTE PROMPT (no lo construyas)
Pagos reales con RevenueCat, login con Apple, widget, finanzas compartidas.

# CÓMO TRABAJAR
Orden: 1, 2, 3, 4, 5, 6, 7, 8. No pases a la siguiente hasta que la actual esté verde.
- Antes de cada sección: escribe las pruebas de la lógica en lib/finance (o el módulo que toque) y después impleméntala. Las pantallas no calculan dinero.
- Sigue el mismo diseño de la app: limpio, sin contaminación visual, palabras simples (nada de términos financieros sin explicar) y la barra inferior como está.
- Todo lo Pro debe verse bloqueado con "Simular Pro" apagado y funcionar completo con el interruptor prendido.
- Al terminar cada sección: typecheck, lint y test; commit y push; publica una actualización con EAS Update en la rama preview; y actualiza docs/PROGRESS.md.
- Nunca escribas llaves en el código ni montos en console.log.
- Si te atoras más de 3 intentos, documéntalo en docs/PROGRESS.md y sigue con la siguiente sección.
- Vuelve a leer este archivo al empezar cada sección.

# AL TERMINAR
Dame un reporte corto: qué funciona, qué no, las decisiones que tomaste, el resultado de las pruebas, qué tengo que hacer yo (Google Cloud, token de Banxico) y cómo probarlo en Expo Go con "Simular Pro".
