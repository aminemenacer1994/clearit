import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/Text';
import type { SwipeLessonStep } from '@/swipe/swipeLesson';
import { radius, spacing, useTheme } from '@/theme';

type SwipeLessonCoachProps = {
  step: SwipeLessonStep | null;
  finished: boolean;
};

const nudge = {
  left: { x: -8, y: 0 },
  right: { x: 8, y: 0 },
  up: { x: 0, y: -8 },
  down: { x: 0, y: 8 },
} as const;

export function SwipeLessonCoach({ step, finished }: SwipeLessonCoachProps) {
  const { colors } = useTheme();
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);

  useEffect(() => {
    if (!step || finished) {
      offsetX.value = 0;
      offsetY.value = 0;
      return;
    }
    const delta = nudge[step.direction];
    offsetX.value = withRepeat(
      withSequence(
        withTiming(delta.x, { duration: 520, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 520, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    offsetY.value = withRepeat(
      withSequence(
        withTiming(delta.y, { duration: 520, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 520, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [finished, offsetX, offsetY, step]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value }, { translateY: offsetY.value }],
  }));

  if (finished || !step) {
    return null;
  }

  return (
    <View
      style={[styles.wrap, { borderColor: colors.border, backgroundColor: colors.surface }]}
      accessibilityLiveRegion="polite">
      <Animated.View style={[styles.hint, pulseStyle, { backgroundColor: colors.sage }]}>
        <AppText variant="label" accessibilityRole="text">
          {step.instruction}
        </AppText>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.sm,
  },
  hint: {
    borderRadius: radius.button,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: spacing.touchTarget,
    justifyContent: 'center',
  },
});