import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useHasFeature } from '@/lib/plan';
import { PRO_FEATURES, type ProFeature } from '@/lib/planConfig';
import { spacing, useTheme } from '@/theme';

import { Button, Card, Chip, Icon, Row, T, type IconName } from './ui';

/**
 * Función Pro bloqueada: dice qué hace y ofrece "Conocer Pro".
 * No bloquea nada gratis: se usa solo en lugar de la función Pro.
 */
export function ProLocked({
  feature,
  compact,
  body,
}: {
  feature: ProFeature;
  /** Una fila tocable en lugar de la tarjeta completa. */
  compact?: boolean;
  /** Texto en lugar de la descripción por defecto. */
  body?: string;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const info = PRO_FEATURES[feature];
  const goPro = () => router.push({ pathname: '/pro', params: { de: feature } });

  if (compact) {
    return (
      <Card onPress={goPro} accessibilityLabel={`${info.title}. Función Pro. Conocer Pro`}>
        <Row gap={spacing.md}>
          <Icon name={info.icon as IconName} color={colors.link} size={22} />
          <View style={{ flex: 1, gap: 2 }}>
            <T style={{ fontWeight: '700' }}>{info.title}</T>
            <T variant="caption">{body ?? info.description}</T>
          </View>
          <Chip label="Pro" tone="primary" />
        </Row>
      </Card>
    );
  }

  return (
    <Card style={{ gap: spacing.md, alignItems: 'center', paddingVertical: spacing.xl }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={info.icon as IconName} size={30} color={colors.link} />
      </View>
      <Chip label="Pro" tone="primary" icon="sparkles" />
      <T variant="subtitle" align="center">
        {info.title}
      </T>
      <T variant="caption" align="center">
        {body ?? info.description}
      </T>
      <Button title="Conocer Pro" onPress={goPro} style={{ alignSelf: 'stretch' }} />
    </Card>
  );
}

/** Muestra `children` con Pro; si no, la tarjeta de bloqueo. */
export function ProGate({
  feature,
  children,
  body,
}: {
  feature: ProFeature;
  children: ReactNode;
  body?: string;
}) {
  const allowed = useHasFeature(feature);
  if (allowed) return <>{children}</>;
  return <ProLocked feature={feature} body={body} />;
}
