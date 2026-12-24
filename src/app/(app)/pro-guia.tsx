import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Row, Screen, T } from '@/components/ui';
import { PRO_GUIDE_STEPS, PRO_GUIDE_SEEN_KEY, stepText } from '@/features/proGuide/proGuide';
import { track } from '@/lib/analytics';
import { PRO_FEATURES } from '@/lib/planConfig';
import { radius, spacing, useTheme } from '@/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/** Bienvenida a Pro: un paso por función, con "Probar". Se puede salir en cualquier momento. */
export default function ProGuia() {
  const router = useRouter();
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const step = PRO_GUIDE_STEPS[index];
  if (!step) return null;
  const info = PRO_FEATURES[step.feature];
  const last = index === PRO_GUIDE_STEPS.length - 1;

  const markSeen = () => AsyncStorage.setItem(PRO_GUIDE_SEEN_KEY, '1').catch(() => undefined);

  const close = () => {
    markSeen();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const next = () => {
    if (last) {
      track('pro_guide_completed', { steps: PRO_GUIDE_STEPS.length });
      close();
      return;
    }
    setIndex(index + 1);
  };

  const tryIt = () => {
    markSeen();
    router.replace(step.route as Href);
  };

  return (
    <Screen contentStyle={{ gap: spacing.xl, flexGrow: 1 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="caption" accessibilityLabel={`Paso ${index + 1} de ${PRO_GUIDE_STEPS.length}`}>
          {index + 1} de {PRO_GUIDE_STEPS.length}
        </T>
        <Button title="Salir" small variant="ghost" onPress={close} />
      </Row>

      {/* Avance (también en texto arriba: el color no es la única señal) */}
      <View
        style={{ flexDirection: 'row', gap: 4 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {PRO_GUIDE_STEPS.map((s, i) => (
          <View
            key={s.feature}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i <= index ? colors.primary : colors.inputBorder,
            }}
          />
        ))}
      </View>

      <View style={{ flex: 1, justifyContent: 'center', gap: spacing.lg, alignItems: 'center' }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: radius.xl,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={info.icon as IoniconName} size={44} color={colors.link} />
        </View>
        {index === 0 ? (
          <T variant="caption" align="center">
            Ya tienes Pro
          </T>
        ) : null}
        <T variant="title" align="center" accessibilityRole="header">
          {info.title}
        </T>
        <T align="center" color={colors.textMuted}>
          {stepText(step, info.description)}
        </T>
        <Button title="Probar" icon="arrow-forward" variant="secondary" onPress={tryIt} />
      </View>

      <Row>
        {index > 0 ? (
          <Button
            title="Atrás"
            variant="ghost"
            style={{ flex: 1 }}
            onPress={() => setIndex(index - 1)}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Button title={last ? 'Listo' : 'Siguiente'} style={{ flex: 1 }} onPress={next} />
      </Row>
    </Screen>
  );
}
