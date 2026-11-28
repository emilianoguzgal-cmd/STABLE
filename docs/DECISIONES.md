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
