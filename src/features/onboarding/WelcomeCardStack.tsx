import { useEffect, useMemo } from 'react';
import { AccessibilityInfo, Animated, I18nManager, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { prefersReducedMotion, refreshReduceMotion, setReduceMotion } from '@/swipe/haptics';
import { radius, spacing, useTheme } from '@/theme';

const STACK_LAYERS = [
  { tint: 'forest' as const, rotate: '-2deg', offsetY: 14, offsetX: 10 },
  { tint: 'mint' as const, rotate: '1.5deg', offsetY: 7, offsetX: 5 },
  { tint: 'sage' as const, rotate: '0deg', offsetY: 0, offsetX: 0 },
] as const;

export function WelcomeCardStack() {
  const { colors, direction } = useTheme();
  const opacity = useMemo(() => new Animated.Value(0), []);
  const lift = useMemo(() => new Animated.Value(8), []);
  const rtl = I18nManager.isRTL || direction === 'rtl';
  const bias = rtl ? -1 : 1;

  const tintFor = useMemo(
    () =>
      ({
        forest: colors.frostedGreen,
        mint: colors.sage,
        sage: colors.surface,
      }) as const,
    [colors.frostedGreen, colors.sage, colors.surface],
  );

  useEffect(() => {
    let mounted = true;
    void refreshReduceMotion().then(() => {
      if (!mounted) {
        return;
      }
      if (prefersReducedMotion()) {
        opacity.setValue(1);
        lift.setValue(0);
        return;
      }
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(lift, {
          toValue: 0,
          duration: 420,
          useNativeDriver: true,
        }),
      ]).start();
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
      if (enabled) {
        opacity.stopAnimation();
        lift.stopAnimation();
        opacity.setValue(1);
        lift.setValue(0);
      }
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [lift, opacity]);

  return (
    <Animated.View
      accessibilityRole="image"
      accessibilityLabel="Stacked explanation cards"
      style={[styles.stack, { opacity, transform: [{ translateY: lift }] }]}>
      {STACK_LAYERS.map((layer, index) => (
        <View
          key={layer.tint}
          style={[
            styles.card,
            {
              backgroundColor: tintFor[layer.tint],
              borderColor: colors.border,
              shadowColor: colors.text,
              zIndex: index + 1,
              transform: [
                { translateX: layer.offsetX * bias },
                { translateY: layer.offsetY },
                { rotate: layer.rotate },
              ],
            },
            index < STACK_LAYERS.length - 1 ? styles.backCard : null,
          ]}>
          {index === STACK_LAYERS.length - 1 ? (
            <>
              <AppText variant="caption" color="muted">
                Bill
              </AppText>
              <View style={[styles.line, styles.lineShort, { backgroundColor: colors.border }]} />
              <View style={[styles.line, { backgroundColor: colors.border }]} />
              <View style={[styles.line, styles.lineMedium, { backgroundColor: colors.border }]} />
            </>
          ) : null}
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stack: {
    alignSelf: 'stretch',
    minHeight: 152,
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  card: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    top: 0,
    borderWidth: 1,
    borderRadius: radius.card,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
    minHeight: 120,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  backCard: {
    opacity: 0.92,
  },
  line: {
    height: 8,
    borderRadius: 4,
    alignSelf: 'stretch',
    opacity: 0.65,
  },
  lineShort: {
    width: '42%',
  },
  lineMedium: {
    width: '78%',
  },
});