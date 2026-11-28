import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Divider, Icon, ListItem, Screen, T } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';

export default function Ajustes() {
  const router = useRouter();
  const { signOut } = useAuth();
  const links = [
    { title: 'Gastos fijos y variables', icon: 'calendar', href: '/config/gastos' },
    { title: 'Grupos de gastos', icon: 'albums', href: '/config/grupos' },
    { title: 'Categorías y colores', icon: 'color-palette', href: '/config/categorias' },
    { title: 'Suscripciones', icon: 'play-circle', href: '/suscripciones' },
  ] as const;
  return (
    <Screen>
      <T variant="title">Ajustes</T>
      <Card style={{ paddingVertical: 0 }}>
        {links.map((l, i) => (
          <View key={l.href}>
            {i > 0 ? <Divider /> : null}
            <ListItem
              title={l.title}
              left={<Icon name={l.icon} />}
              onPress={() => router.push(l.href)}
              chevron
            />
          </View>
        ))}
      </Card>
      <Button title="Cerrar sesión" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
