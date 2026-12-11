import Constants from 'expo-constants';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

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
import { deleteAccount, exportCsv } from '@/features/account/service';
import { useAuth } from '@/features/auth/AuthProvider';
import { useProfile } from '@/features/data/queries';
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
            left={
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={l.icon} size={20} color={colors.link} />
              </View>
            }
            onPress={() => router.push(l.href)}
            chevron
          />
        </View>
      ))}
    </Card>
  );
}

export default function Ajustes() {
  const { signOut, session } = useAuth();
  const { mode, setMode, colors } = useTheme();
  const profile = useProfile();
  const [exporting, setExporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [confirmOut, setConfirmOut] = useState(false);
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
    <Screen>
      <T variant="title">Ajustes</T>
      {session?.user.email ? <T variant="caption">{session.user.email}</T> : null}
      {msg ? <Banner tone="warning" icon="alert-circle" title={msg} /> : null}

      <SectionTitle>Tu dinero</SectionTitle>
      <LinkList
        items={[
          {
            title: 'Ingreso y periodo',
            subtitle: incomeSubtitle,
            icon: 'wallet-outline',
            href: '/config/ingreso',
          },
          { title: 'Gastos fijos y variables', icon: 'calendar-outline', href: '/config/gastos' },
          { title: 'Grupos de gastos', icon: 'albums-outline', href: '/config/grupos' },
          {
            title: 'Categorías y colores',
            icon: 'color-palette-outline',
            href: '/config/categorias',
          },
          { title: 'Suscripciones', icon: 'sync', href: '/suscripciones' },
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
      </Card>
      <LinkList
        items={[
          {
            title: 'PIN y biometría',
            subtitle: 'Bloqueo automático',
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
      <Card style={{ gap: 2 }}>
        <T variant="label">Moneda</T>
        <T>MXN · Peso mexicano</T>
      </Card>

      <SectionTitle>Tus datos</SectionTitle>
      <Button
        title="Exportar movimientos (CSV)"
        icon="download-outline"
        variant="secondary"
        onPress={doExport}
        loading={exporting}
      />

      <SectionTitle>Tu cuenta</SectionTitle>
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
          <T variant="caption">Tus datos se quedan guardados. Vuelves a entrar con tu correo.</T>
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
        STABL {Constants.expoConfig?.version ?? ''} · Tranquilidad financiera
      </T>
    </Screen>
  );
}
