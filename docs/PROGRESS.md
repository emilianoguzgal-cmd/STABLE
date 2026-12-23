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
| 2. Login con Google | ⏳ |
| 3. Tarjetas de crédito y MSI | ⏳ |
| 4. ¿Me alcanza? y proyección | ⏳ |
| 5. Gastos anuales y aguinaldo/PTU | ⏳ |
| 6. Metas ilimitadas y análisis | ⏳ |
| 7. Multimoneda | ⏳ |
| 8. Exportar y personalización | ⏳ |

## Lo que tienes que hacer tú

### Subir las migraciones a Supabase (antes de probar lo Pro)

Las funciones Pro usan tablas nuevas. Desde el Codespace no hay sesión de Supabase, así que no las pude subir.
Lo gratis sigue funcionando sin ellas; lo Pro marcará error hasta que las subas.

```bash
npx supabase login          # abre el navegador; inicia sesión con tu cuenta de Supabase
npx supabase db push        # sube las migraciones nuevas al proyecto STABL
```
