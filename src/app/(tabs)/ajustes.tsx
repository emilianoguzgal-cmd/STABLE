import { Button, Screen, T } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';

export default function Ajustes() {
  const { signOut } = useAuth();
  return (
    <Screen>
      <T variant="title">Ajustes</T>
      <Button title="Cerrar sesión" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
