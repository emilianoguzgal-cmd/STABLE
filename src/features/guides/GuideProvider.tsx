import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Modal,
  Pressable,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Button, Row, T } from '@/components/ui';
import { track } from '@/lib/analytics';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { radius, spacing, useTheme } from '@/theme';

import {
  GUIDES,
  advanceGuide,
  isLastStep,
  parseSeen,
  placeCard,
  serializeSeen,
  shouldShowGuide,
  stepLabel,
  type GuideId,
  type GuideProgress,
  type Rect,
} from './guides';

const KEY = 'stabl.guides.v1';

type ViewNode = ComponentRef<typeof View>;

interface Ctx {
  register: (id: string, node: ViewNode | null) => void;
  start: (id: GuideId) => void;
  reset: () => Promise<void>;
  /** Para otras guías (Pro): no encimar */
  busy: boolean;
}

const GuideContext = createContext<Ctx | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const nodes = useRef(new Map<string, ViewNode>());
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [progress, setProgress] = useState<GuideProgress | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(170);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setSeen(parseSeen(raw)))
      .catch(() => setSeen(new Set()));
  }, []);

  const markSeen = useCallback((id: GuideId) => {
    setSeen((prev) => {
      const next = new Set(prev ?? []);
      next.add(id);
      AsyncStorage.setItem(KEY, serializeSeen(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const start = useCallback(
    (id: GuideId) => {
      if (!seen || progress || !shouldShowGuide(seen, id)) return;
      setProgress({ id, index: 0 });
    },
    [seen, progress],
  );

  // Mide el elemento del paso actual
  useEffect(() => {
    if (!progress) return;
    const target = GUIDES[progress.id][progress.index]?.target;
    const node = target ? nodes.current.get(target) : undefined;
    if (!node) {
      setRect(null);
      return;
    }
    node.measureInWindow((x: number, y: number, width: number, h: number) => {
      const visible = h > 0 && y + h > 0 && y < height;
      setRect(visible ? { x, y, width, height: h } : null);
    });
  }, [progress, height]);

  const act = (action: 'next' | 'skip') => {
    if (!progress) return;
    const next = advanceGuide(progress, action);
    if (!next) {
      markSeen(progress.id);
      if (action === 'next') track('guide_completed', { guide: progress.id });
    }
    setProgress(next);
  };

  const reset = useCallback(async () => {
    await AsyncStorage.removeItem(KEY).catch(() => undefined);
    setSeen(new Set());
  }, []);

  const register = useCallback((id: string, node: ViewNode | null) => {
    if (node) nodes.current.set(id, node);
    else nodes.current.delete(id);
  }, []);

  const value = useMemo(
    () => ({ register, start, reset, busy: progress !== null }),
    [register, start, reset, progress],
  );

  const step = progress ? GUIDES[progress.id][progress.index] : undefined;
  const place = placeCard(rect, height, cardHeight);
  const pad = 6;
  const hole = rect
    ? {
        x: rect.x - pad,
        y: rect.y - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;
  const shade = 'rgba(0,0,0,0.6)';

  return (
    <GuideContext.Provider value={value}>
      {children}
      <Modal
        transparent
        visible={!!step}
        animationType={reduced ? 'none' : 'fade'}
        onRequestClose={() => act('skip')}
        statusBarTranslucent
      >
        {step && progress ? (
          <View style={{ flex: 1 }} accessibilityViewIsModal>
            {/* Fondo oscuro con un hueco sobre lo que se señala */}
            {hole ? (
              <>
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 0,
                    height: Math.max(0, hole.y),
                    backgroundColor: shade,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: hole.y + hole.height,
                    bottom: 0,
                    backgroundColor: shade,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: 0,
                    width: Math.max(0, hole.x),
                    top: hole.y,
                    height: hole.height,
                    backgroundColor: shade,
                  }}
                />
                <View
                  style={{
                    position: 'absolute',
                    left: hole.x + hole.width,
                    right: 0,
                    top: hole.y,
                    height: hole.height,
                    backgroundColor: shade,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: hole.x,
                    top: hole.y,
                    width: hole.width,
                    height: hole.height,
                    borderRadius: radius.md,
                    borderWidth: 2,
                    borderColor: colors.primary,
                  }}
                />
              </>
            ) : (
              <View style={{ ...absoluteFill, backgroundColor: shade }} />
            )}
            <View
              onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
              style={{
                position: 'absolute',
                left: spacing.lg,
                right: spacing.lg,
                top: place.top,
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                padding: spacing.lg,
                gap: spacing.sm,
              }}
            >
              <T variant="caption">{stepLabel(progress)}</T>
              <T variant="subtitle" accessibilityRole="header">
                {step.title}
              </T>
              {step.body ? <T color={colors.textMuted}>{step.body}</T> : null}
              <Row style={{ justifyContent: 'space-between', marginTop: spacing.sm }}>
                <Pressable
                  onPress={() => act('skip')}
                  accessibilityRole="button"
                  accessibilityLabel="Saltar guía"
                  hitSlop={8}
                  style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}
                >
                  <T color={colors.link} style={{ fontWeight: '700' }}>
                    Saltar
                  </T>
                </Pressable>
                <Button
                  title={isLastStep(progress) ? 'Listo' : 'Siguiente'}
                  small
                  onPress={() => act('next')}
                />
              </Row>
            </View>
          </View>
        ) : null}
      </Modal>
    </GuideContext.Provider>
  );
}

const absoluteFill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;

/** Marca un elemento que una guía puede señalar. */
export function GuideTarget({
  id,
  children,
  style,
}: {
  id: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const ctx = useContext(GuideContext);
  const register = ctx?.register;
  const ref = useCallback((node: ViewNode | null) => register?.(id, node), [register, id]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/** Muestra la guía de esta pantalla la primera vez, cuando ya cargó (ready). */
export function useGuide(id: GuideId, ready: boolean) {
  const ctx = useContext(GuideContext);
  const start = ctx?.start;
  useEffect(() => {
    if (!ready || !start) return;
    // Un momento para que la pantalla termine de acomodarse antes de medir
    const t = setTimeout(() => start(id), 700);
    return () => clearTimeout(t);
  }, [id, ready, start]);
}

export function useGuides() {
  const ctx = useContext(GuideContext);
  return {
    reset: ctx?.reset ?? (async () => undefined),
    busy: ctx?.busy ?? false,
  };
}
