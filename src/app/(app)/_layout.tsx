import { Stack } from 'expo-router';

import { useAppSync } from '@/features/data/useAppSync';
import {
  useNotificationRouting,
  useNotificationScheduler,
} from '@/features/notifications/useNotifications';
import { GuideProvider } from '@/features/guides/GuideProvider';
import { useProGuideTrigger } from '@/features/proGuide/useProGuideTrigger';
import { useSharedRealtime } from '@/features/shared/hooks';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/theme';

/** Zona de la app (requiere sesión y onboarding). */
export default function AppLayout() {
  const { colors } = useTheme();
  // "Reducir movimiento": las pantallas aparecen sin deslizarse
  const reduced = useReducedMotion();
  useAppSync();
  useNotificationRouting();
  useNotificationScheduler();
  useSharedRealtime();
  useProGuideTrigger();
  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
    headerShadowVisible: false,
    headerBackTitle: 'Atrás',
    headerTransparent: false,
  } as const;
  return (
    <GuideProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: reduced ? 'fade' : 'default',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="ajustes" options={{ ...header, title: 'Ajustes' }} />
        <Stack.Screen name="config/gasto/[id]" options={{ ...header, title: 'Gasto' }} />
        <Stack.Screen name="config/grupos" options={{ ...header, title: 'Grupos de gastos' }} />
        <Stack.Screen name="config/grupo/[id]" options={{ ...header, title: 'Grupo' }} />
        <Stack.Screen name="config/categorias" options={{ ...header, title: 'Categorías' }} />
        <Stack.Screen
          name="cierre"
          options={{ presentation: 'fullScreenModal', gestureEnabled: false }}
        />
        <Stack.Screen name="pago/[id]" options={{ ...header, title: 'Pago' }} />
        <Stack.Screen
          name="recibo/[id]"
          options={{ ...header, title: 'Recibo', presentation: 'modal' }}
        />
        <Stack.Screen name="grupo/[id]" options={{ ...header, title: 'Grupo' }} />
        <Stack.Screen
          name="por-pagar"
          options={{ ...header, title: 'Tu Saldo libre', presentation: 'modal' }}
        />
        <Stack.Screen
          name="ajuste-saldo"
          options={{ ...header, title: 'Editar saldo', presentation: 'modal' }}
        />
        <Stack.Screen
          name="meta/nueva"
          options={{ ...header, title: 'Nueva meta', presentation: 'modal' }}
        />
        <Stack.Screen name="meta/[id]" options={{ ...header, title: 'Meta' }} />
        <Stack.Screen
          name="config/ingreso"
          options={{ ...header, title: 'Ingreso y fechas de pago' }}
        />
        <Stack.Screen name="config/seguridad" options={{ ...header, title: 'PIN y biometría' }} />
        <Stack.Screen
          name="config/notificaciones"
          options={{ ...header, title: 'Notificaciones' }}
        />
        <Stack.Screen
          name="revision-semanal"
          options={{ ...header, title: 'Revisión semanal', presentation: 'modal' }}
        />
        <Stack.Screen name="suscripciones" options={{ ...header, title: 'Suscripciones' }} />
        <Stack.Screen name="tarjetas/index" options={{ ...header, title: 'Tarjetas' }} />
        <Stack.Screen name="tarjetas/[id]" options={{ ...header, title: 'Tarjeta' }} />
        <Stack.Screen
          name="tarjetas/editar"
          options={{ ...header, title: 'Tarjeta', presentation: 'modal' }}
        />
        <Stack.Screen
          name="tarjetas/pagar"
          options={{ ...header, title: 'Pagar tarjeta', presentation: 'modal' }}
        />
        <Stack.Screen name="tarjetas/msi" options={{ ...header, title: 'Meses sin intereses' }} />
        <Stack.Screen name="prestamos/index" options={{ ...header, title: 'Préstamos' }} />
        <Stack.Screen
          name="prestamos/nuevo"
          options={{ ...header, title: 'Nuevo préstamo', presentation: 'modal' }}
        />
        <Stack.Screen name="prestamos/[id]" options={{ ...header, title: 'Préstamo' }} />
        <Stack.Screen name="compartidos/index" options={{ ...header, title: 'Compartidos' }} />
        <Stack.Screen
          name="compartidos/nuevo"
          options={{ ...header, title: 'Nuevo grupo', presentation: 'modal' }}
        />
        <Stack.Screen
          name="compartidos/unirse"
          options={{ ...header, title: 'Entrar a un grupo', presentation: 'modal' }}
        />
        <Stack.Screen name="compartidos/[id]" options={{ ...header, title: 'Grupo' }} />
        <Stack.Screen
          name="compartidos/gasto"
          options={{ ...header, title: 'Gasto compartido', presentation: 'modal' }}
        />
        <Stack.Screen
          name="compartidos/liquidar"
          options={{ ...header, title: 'Liquidar', presentation: 'modal' }}
        />
        <Stack.Screen
          name="pro-guia"
          options={{ presentation: 'fullScreenModal', gestureEnabled: true }}
        />
        <Stack.Screen name="exportar" options={{ ...header, title: 'Exportar' }} />
        <Stack.Screen name="analisis" options={{ ...header, title: 'Análisis' }} />
        <Stack.Screen name="anuales/index" options={{ ...header, title: 'Gastos anuales' }} />
        <Stack.Screen
          name="anuales/editar"
          options={{ ...header, title: 'Gasto anual', presentation: 'modal' }}
        />
        <Stack.Screen
          name="anuales/pagar"
          options={{ ...header, title: 'Pagar', presentation: 'modal' }}
        />
        <Stack.Screen
          name="reparto"
          options={{ ...header, title: '¿Cómo lo repartimos?', presentation: 'modal' }}
        />
        <Stack.Screen
          name="me-alcanza"
          options={{ ...header, title: '¿Me alcanza?', presentation: 'modal' }}
        />
        <Stack.Screen name="pro" options={{ ...header, title: 'Planes', presentation: 'modal' }} />
      </Stack>
    </GuideProvider>
  );
}
