import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Divider,
  Field,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionTitle,
  Segmented,
  Spacer,
  T,
  type IconName,
} from '@/components/ui';
import { AccentPicker } from '@/components/AccentPicker';
import { deleteAccount, exportCsv } from '@/features/account/service';
import { useAuth } from '@/features/auth/AuthProvider';
import { useGuides } from '@/features/guides/GuideProvider';
import { useOfflineStatus } from '@/features/offline/OfflineProvider';
import { useProfile } from '@/features/data/queries';
import { usePlanControls } from '@/lib/plan';
import { useTheme, type ThemeMode } from '@/theme';
import { spacing } from '@/theme';

interface LinkItem {
  title: string;
  subtitle?: string;
  icon: IconName;
  href: Href;
}

function LinkList({ items }: { items: LinkItem[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Card style={{ paddingVertical: 0 }}>
      {items.map((l, i) => (
        <View key={l.title}>
          {i > 0 ? <Divider /> : null}
          <ListItem
            title={l.title}
            subtitle={l.subtitle}
            left={<Icon name={l.icon} size={22} color={colors.link} />}
            onPress={() => router.push(l.href)}
            chevron
          />
        </View>
      ))}
    </Card>
  );
}

/** Solo configuración. Administrar gastos vive en la pestaña Gastos. */
export default function Ajustes() {
  const { signOut, session } = useAuth();
  const { mode, setMode, colors } = useTheme();
  const profile = useProfile();
  const planControls = usePlanControls();
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [confirmOut, setConfirmOut] = useState(false);
  const offline = useOfflineStatus();
  const guides = useGuides();
  const [guidesReset, setGuidesReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const p = profile.data;
  const incomeSubtitle = p
    ? `${p.income_type === 'fijo' ? 'Fijo' : 'Variable'} · ${
        p.period_type === 'quincenal'
          ? `quincenal (días ${p.period_start_day1} y ${p.period_start_day2})`
          : `mensual (día ${p.period_start_day1})`
      }`
    : undefined;

  const doExport = async () => {
    setExporting(true);
    setMsg(null);
    try {
      await exportCsv();
    } catch {
      setMsg('No pudimos exportar. Intenta de nuevo.');
    } finally {
      setExporting(false);
    }
  };

  const doDelete = async () => {
    setBusy(true);
    try {
      await deleteAccount();
    } catch {
      setMsg('No pudimos borrar la cuenta. Revisa tu conexión.');
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {msg ? <Banner tone="warning" icon="alert-circle" title={msg} /> : null}

      <LinkList
        items={[
          {
            title: planControls.plan === 'pro' ? 'Tu plan Pro' : 'Conocer STABL Pro',
            subtitle:
              planControls.plan === 'pro' ? 'Activo · ver guía' : 'Tarjetas, MSI, análisis y más',
            icon: 'sparkles-outline',
            href: '/pro',
          },
        ]}
      />
      {planControls.canSimulate ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '700' }}>Simular Pro</T>
              <T variant="caption">Solo en pruebas. No cobra nada.</T>
            </View>
            <Switch
              value={planControls.simulatePro}
              onValueChange={planControls.setSimulatePro}
              trackColor={{ true: colors.link, false: colors.inputBorder }}
              accessibilityLabel="Simular Pro"
            />
          </Row>
        </Card>
      ) : null}

      <SectionTitle>Tu dinero</SectionTitle>
      <LinkList
        items={[
          {
            title: 'Ingreso y fechas de pago',
            subtitle: incomeSubtitle,
            icon: 'wallet-outline',
            href: '/config/ingreso',
          },
          {
            title: 'Categorías y colores',
            icon: 'color-palette-outline',
            href: '/config/categorias',
          },
        ]}
      />

      <SectionTitle>App</SectionTitle>
      <Card style={{ gap: spacing.sm }}>
        <T variant="label">Apariencia</T>
        <Segmented<ThemeMode>
          options={[
            { value: 'system', label: 'Sistema' },
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Oscuro' },
          ]}
          value={mode}
          onChange={setMode}
        />
        <T variant="label">Color</T>
        <AccentPicker />
      </Card>
      <LinkList
        items={[
          {
            title: 'PIN y biometría',
            icon: 'lock-closed-outline',
            href: '/config/seguridad',
          },
          {
            title: 'Notificaciones',
            icon: 'notifications-outline',
            href: '/config/notificaciones',
          },
        ]}
      />
      <Button
        title={guidesReset ? 'Las verás al entrar a cada pantalla' : 'Ver guías otra vez'}
        icon={guidesReset ? 'checkmark' : 'help-circle-outline'}
        variant="secondary"
        onPress={async () => {
          await guides.reset();
          setGuidesReset(true);
        }}
      />
      <SectionTitle>Tu cuenta</SectionTitle>
      {session?.user.email ? <T variant="caption">{session.user.email}</T> : null}
      <LinkList
        items={[
          {
            title: 'Exportar PDF y Excel',
            subtitle: planControls.plan === 'pro' ? 'Resumen del mes y movimientos' : 'Pro',
            icon: 'share-outline',
            href: '/exportar',
          },
        ]}
      />
      <Button
        title="Descargar movimientos (CSV)"
        icon="download-outline"
        variant="secondary"
        onPress={doExport}
        loading={exporting}
      />

      {!confirmOut ? (
        <Button
          title="Cerrar sesión"
          icon="log-out-outline"
          variant="secondary"
          onPress={() => setConfirmOut(true)}
        />
      ) : (
        <Card style={{ gap: spacing.md }}>
          <T style={{ fontWeight: '700' }}>¿Cerrar sesión?</T>
          <T variant="caption">
            {offline.pending > 0
              ? `Tienes ${offline.pending === 1 ? '1 cambio' : `${offline.pending} cambios`} sin subir. Si sales ahora, se pierden. Conéctate a internet antes de salir.`
              : 'Tus datos se quedan guardados. Vuelves a entrar con tu correo.'}
          </T>
          <Row>
            <Button
              title="Cancelar"
              variant="ghost"
              style={{ flex: 1 }}
              onPress={() => setConfirmOut(false)}
            />
            <Button title="Cerrar sesión" style={{ flex: 1 }} onPress={signOut} />
          </Row>
        </Card>
      )}
      <Spacer size={spacing.xl} />
      <Divider />
      {!confirmDelete ? (
        <Button
          title="Borrar mi cuenta"
          icon="trash-outline"
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
        />
      ) : (
        <Card style={{ gap: spacing.md, borderColor: colors.warning, borderWidth: 1 }}>
          <T style={{ fontWeight: '700' }}>¿Seguro? Esto borra tu cuenta y todos tus datos.</T>
          <T variant="caption">No se puede deshacer. Si quieres, exporta tus movimientos antes.</T>
          <Field
            label='Escribe "BORRAR" para confirmar'
            value={deleteText}
            onChangeText={setDeleteText}
            autoCapitalize="characters"
          />
          <Button
            title="Borrar definitivamente"
            variant="danger"
            disabled={deleteText.trim().toUpperCase() !== 'BORRAR'}
            onPress={doDelete}
            loading={busy}
          />
          <Button title="Cancelar" variant="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      )}
      <T variant="caption" align="center">
        STABL {Constants.expoConfig?.version ?? ''}
      </T>
    </Screen>
  );
}
