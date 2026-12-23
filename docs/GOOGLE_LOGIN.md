# Login con Google: lo que tienes que hacer tú

El código ya está listo. El botón **"Continuar con Google"** aparece solo cuando Google está activado en
Supabase (la app lo consulta sola), así que mientras no termines estos pasos nadie verá un botón roto.

Nunca pegues llaves en el chat ni en el código: el Client ID y el Client Secret van **solo** en el panel de Supabase.

## 1. Google Cloud (≈10 min)

1. Entra a <https://console.cloud.google.com/> con la cuenta de Google del proyecto.
2. Arriba, selector de proyecto → **Nuevo proyecto** → nombre `STABL` → Crear. Selecciónalo.
3. Menú ☰ → **APIs y servicios** → **Pantalla de consentimiento de OAuth** (en la consola nueva: *Google Auth Platform* → *Branding*).
   - Tipo de usuario: **Externo**.
   - Nombre de la app: `STABL`. Correo de asistencia: el tuyo. Logo: opcional.
   - Dominios autorizados: agrega `supabase.co`.
   - Correo de contacto del desarrollador: el tuyo. Guardar.
   - **Permisos (scopes)**: agrega solo `openid`, `.../auth/userinfo.email` y `.../auth/userinfo.profile`.
   - **Usuarios de prueba** (*Audience*): agrega tu correo y el de tu socio. Mientras la app esté en "Prueba",
     solo esos correos pueden entrar. Cuando quieran abrirlo a todos: **Publicar app**.
4. **APIs y servicios → Credenciales → Crear credenciales → ID de cliente de OAuth** (*Clients → Create client*).
   - Tipo de aplicación: **Aplicación web** (sí, web: quien habla con Google es Supabase).
   - Nombre: `STABL Supabase`.
   - **URI de redireccionamiento autorizados** → Agregar:
     `https://zusksspovkqvomuyfsfu.supabase.co/auth/v1/callback`
   - Crear. Se muestran el **ID de cliente** y el **Secreto del cliente**. Déjalos en esa ventana (o descárgalos en JSON) para el paso 2.

## 2. Supabase (≈3 min)

1. <https://supabase.com/dashboard/project/zusksspovkqvomuyfsfu> → **Authentication** → **Sign In / Providers** → **Google**.
2. Activa **Enable Sign in with Google**.
3. Pega ahí el **Client ID** y el **Client Secret** del paso 1. Guardar.
4. **Authentication → URL Configuration → Redirect URLs** → *Add URL*, agrega estas dos:
   - `exp://**` ← para Expo Go (su dirección cambia cada vez, por eso el comodín).
   - `stabl://**` ← para cuando tengan build propia (TestFlight / App Store).
5. Guardar.

## 3. Probar en Expo Go

1. Abre la actualización de la rama `preview` en Expo Go. Si ya estaba abierta, ciérrala y ábrela de nuevo.
2. En la pantalla de entrar aparece **"Continuar con Google"**. Tócalo, elige tu cuenta y regresas a STABL con sesión iniciada.
3. Si la cuenta es nueva, pasa por el onboarding como cualquier registro. El nombre se toma de Google.

## Si algo falla

| Qué ves | Qué revisar |
| --- | --- |
| No aparece el botón | Google no está activado en Supabase (paso 2.2) o no hay internet. |
| Google dice `redirect_uri_mismatch` | La URI del paso 1.4 debe ser exactamente `https://zusksspovkqvomuyfsfu.supabase.co/auth/v1/callback`. |
| Google dice "Acceso bloqueado / app no verificada" | Agrega el correo como usuario de prueba (paso 1.3) o publica la app. |
| Regresas a la app pero sin sesión, o Supabase abre `localhost:3000` | Falta `exp://**` en Redirect URLs (paso 2.4). |

## Notas

- Si alguien ya tiene cuenta con correo y contraseña y entra con Google con **el mismo correo**, Supabase une las dos cuentas (mismo usuario, mismos datos).
- Al cerrar sesión se borra el PIN de ese teléfono, igual que con correo.
- Login con Apple queda fuera de este alcance. Cuando haya build para App Store, Apple pide ofrecer "Iniciar sesión con Apple" si hay login con Google.
