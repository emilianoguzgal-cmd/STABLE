import { Redirect } from 'expo-router';

/**
 * Regreso del login con Google. La sesión ya la guarda `signInWithGoogle`;
 * si el sistema abre esta ruta, solo regresamos al inicio.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
