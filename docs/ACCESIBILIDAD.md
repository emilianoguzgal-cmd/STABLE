# Accesibilidad: qué se corrigió (24/12/2026)

Revisión de toda la app, incluidas las pantallas nuevas del Paquete 3.

## En toda la app (componentes compartidos)

- **Montos con VoiceOver** (`Money`): se leen como "3 mil 423 pesos", "menos 2 mil 599 pesos", "50 pesos con 50 centavos" o "aproximadamente…" en los recibos estimados. Antes decía "$3,423". Función `spokenMoney` con pruebas.
- **Montos con letra grande** (`Money`): se encogen para caber en vez de cortarse con "…".
- **Títulos**: los de pantalla (`T variant="title"`) y de sección (`SectionTitle`) se anuncian como encabezado.
- **Pestañas** (`Segmented`): se anuncian como pestañas. Con letra muy grande (≥ 135%) las opciones van una debajo de otra y no se parten las palabras.
- **Contraste**: una prueba revisa 32 pares de colores en los 4 temas, en claro y oscuro (256 casos). Se corrigieron dos colores en modo claro: el coral de "Por pagar" (`owed`, 4.3 → 4.7:1 sobre el fondo) y el borde de campos (`inputBorder`, 2.98 → 3.2:1).
- **Reducir movimiento** (`useReducedMotion`): las pantallas aparecen con fundido en vez de deslizarse, y la celebración y la guía aparecen sin animación.
- **Celebración**: se marca como diálogo modal para VoiceOver.

## Por pantalla

- **Inicio**:
  - "≈ $427 por día…" es un solo texto que baja de renglón con letra grande. Antes el monto se cortaba ("≈ $…").
  - VoiceOver lo lee como "Aproximadamente 427 pesos por día…".
  - "En tu cuenta / Por pagar" y el saludo ya no se cortan a una línea.
  - VoiceOver lee los montos en palabras en "En tu cuenta / Por pagar".
  - Las barras de presupuesto llevan ícono y texto ("Llevas 85%", "Ya usaste todo").
  - La fila "Te deben / Debes" tiene etiqueta.
- **Próximos pagos** (`PaymentRow`): VoiceOver lee nombre, monto y cuándo vence. Antes no decía el monto.
- **Registro rápido**: VoiceOver lee los atajos con el monto en palabras.
- **Historial**: las pestañas Resumen / Calendario / Movimientos no se parten con letra grande.
- **Análisis**:
  - La gráfica de 6 meses tiene una descripción en texto: cada mes, el más alto y el promedio. Las barras leen el monto en palabras.
  - Cada fila de categoría lee sus meses con montos en palabras.
  - Los nombres de categoría pueden ocupar 2 líneas.
- **Metas**: cada tarjeta lee "Meta Viaje, 3 mil 500 pesos de 15 mil pesos, 23%". Antes solo decía el porcentaje.
- **Gastos**: las pestañas Fijos / Recibos / Presupuestos no se parten con letra grande.
- **Tarjetas**:
  - Cada tarjeta lee cuánto pagar y antes de cuándo, o "al corriente".
  - Los nombres de las tarjetas y las filas de MSI pueden ocupar 2 líneas.
- **Gastos anuales**: los nombres pueden ocupar 2 líneas.
- **Categorías**:
  - Los colores miden 44×44 (antes 30×30) y se leen por nombre ("Verde"). Antes decía "Color #27AE60".
  - El color elegido lleva palomita.
  - Los íconos miden 44×44, se leen por nombre en español ("Carrito", "Mascota") y el elegido lleva borde. Antes solo se veía más fuerte y se leía en inglés.
- **Préstamos, Compartidos, Guías** (nuevas):
  - Se hicieron con estas reglas desde el inicio: montos en palabras, chips con ícono y texto (Pagado, Vencido, Al corriente), botones de 44 pt o más y el código de invitación deletreado.
  - La guía es un diálogo modal con título como encabezado y "Saltar" de 44 pt.

## Ya cumplía (revisado)

- Botones de solo ícono de 48 pt con etiqueta (`IconButton`); botones chicos de 44 pt o más; filas de 60 pt.
- Calendario: cada día lee "Día 18, hoy, con gastos".
- Interruptores con etiqueta; campos con etiqueta; barras de progreso con valor.
- Montos negativos con signo "−" e ícono; Saldo libre negativo con texto "Te faltan…".
- Subidas y bajadas en Análisis y Metas con flecha y texto, no solo color.

## Cómo se probó

- Pruebas: `spokenMoney`, `describeBars` y contraste de todos los temas.
- Letra grande: se subió la letra del tema ×1.6 de forma temporal y se revisaron 12 pantallas en web, buscando textos cortados y encimados.
- En el iPhone: Ajustes → Accesibilidad → Pantalla y tamaño de texto → Texto más grande; VoiceOver; y Movimiento → Reducir movimiento.
