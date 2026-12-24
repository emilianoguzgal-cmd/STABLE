# Avance del MVP

| Fase | Estado |
| --- | --- |
| 1. Setup | ✅ |
| 2. Base de datos | ✅ |
| 3. Motor financiero (108 pruebas) | ✅ |
| 4. Auth y rutas protegidas | ✅ |
| 5. Onboarding (5 pasos) | ✅ |
| 6. Plantillas, grupos, categorías y suscripciones | ✅ |
| 7. Periodos y cierre idempotente | ✅ |
| 8. Inicio y ajuste de saldo | ✅ |
| 9. Registro rápido | ✅ |
| 10. Metas | ✅ |
| 11. Historial con insights | ✅ |
| 12. Seguridad y cuenta | ✅ |
| 13. Notificaciones, revisión semanal y celebraciones | ✅ |
| 14. Analítica (PostHog) | ✅ |

## Bloqueos (más de 3 intentos)

_Ninguno por ahora._

# Funciones Pro

| Sección | Estado |
| --- | --- |
| 1. Sistema de planes | ✅ |
| 2. Login con Google | ✅ código listo · falta configurar Google Cloud y Supabase (tú) |
| 3. Tarjetas de crédito y MSI (31 pruebas del motor + 3 de integración) | ✅ |
| 4. ¿Me alcanza? y proyección (16 pruebas) | ✅ |
| 5. Gastos anuales y aguinaldo/PTU (16 pruebas + 3 de integración) | ✅ |
| 6. Metas ilimitadas y análisis (10 pruebas) | ✅ |
| 7. Multimoneda (9 pruebas + 3 de integración) | ✅ Banxico funcionando en la nube (24/12/2026) |
| 8. Exportar y personalización (15 pruebas) | ✅ |

## Lo que tienes que hacer tú

### Login con Google

Sigue [docs/GOOGLE_LOGIN.md](GOOGLE_LOGIN.md): crear el cliente OAuth en Google Cloud, pegar Client ID y Secret en
Supabase → Authentication → Providers → Google, y agregar `exp://**` y `stabl://**` en Redirect URLs.
El botón aparece solo cuando Google ya está activado.

# Paquete 3

| Sección | Estado |
| --- | --- |
| 0. Ajustes rápidos | ✅ 1 meta gratis · Banxico guarda dólar y euro a diario |
| 1. Modo sin internet (17 pruebas + 3 de integración) | ✅ |
| 2. Buscar y filtrar en Historial (14 pruebas) | ✅ |
| 3. Alertas de presupuesto (11 pruebas + 4 del plan de avisos) | ✅ |
| 4. Préstamos personales (14 pruebas de lógica + 3 contra la base, incluida RLS) | ✅ |
| 5. Finanzas compartidas (18 pruebas de lógica + 6 contra la base con RLS y 3 cuentas; tiempo real probado) | ✅ |
| 6. Guía de la primera vez (6 pruebas; probada en web: avanzar, saltar, una sola vez, ver otra vez) | ✅ |
| 7. Guía de Pro (3 pruebas; probada en web: se abre al simular Pro, Probar, Salir, ver otra vez) | ✅ |
| 8. Accesibilidad (lista por pantalla en docs/ACCESIBILIDAD.md; 256 pruebas de contraste + montos en palabras) | ✅ |
| 9. Analítica y errores (offline_sync, search_used, budget_alert + Sentry con limpieza de datos; 6 pruebas) | ✅ código listo · faltan la llave de PostHog y el DSN de Sentry (tú) |

## Lo que tienes que hacer tú (Paquete 3)

- **PostHog**: crea la llave y ponla en `.env` y en expo.dev (entorno preview). Pasos en [docs/ANALITICA_Y_ERRORES.md](ANALITICA_Y_ERRORES.md).
- **Sentry**: crea la cuenta gratis, el proyecto React Native y copia el DSN a los mismos dos lugares. Mismo documento.
- Después: `npm run publicar`, o pídemelo.
