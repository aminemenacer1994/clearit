/* eslint-disable react-hooks/immutability -- Reanimated shared values are updated inside gesture handlers. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { AppText } from '@/components/ui/Text';
import { readSwipeCoachDismissed, writeSwipeCoachDismissed } from '@/swipe/gestureCoachStorage';
import { SNAP_SPRING, decideAxis, meetsSwipeThreshold, resistedDistance } from '@/swipe/gestureThresholds';
import { radius, spacing, useTheme } from '@/theme';

function lessonFor(dx: number, dy: number, vx: number, vy: number): string {
  'worklet';
  const axis = decideAxis(dx, dy);
  if (axis === 'reject') {
    return 'Diagonal drags are ignored.';
  }
  if (axis === 'none' || !meetsSwipeThreshold(dx, dy, vx, vy, axis === 'vertical' ? 'vertical' : 'horizontal')) {
    return 'Drag farther, or flick a little faster.';
  }
  if (axis === 'horizontal') {
    return dx < 0
      ? 'Left shortens this point and stays here.'
      : 'Right marks it read and moves on.';
  }
  return dy < 0 ? 'Up saves this point and stays here.' : 'Down opens the source excerpt and stays here.';
}

export function SwipeGestureCoach() {
  const { colors } = useTheme();
  const [visible, setVisible] = useState<boolean | null>(null);
  const [lesson, setLesson] = useState('Drag the sample.');
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  useEffect(() => {
    let active = true;
    readSwipeCoachDismissed()
      .then((dismissed) => {
        if (active) {
          setVisible(!dismissed);
        }
      })
      .catch(() => {
        if (active) {
          setVisible(true);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const report = useCallback((message: string) => {
    setLesson(message);
  }, []);

  const dismiss = useCallback(() => {
    setVisible(false);
    void writeSwipeCoachDismissed().catch(() => undefined);
  }, []);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((event) => {
          const axis = decideAxis(event.translationX, event.translationY);
          if (axis === 'horizontal') {
            translateX.value = resistedDistance(event.translationX);
            translateY.value = 0;
            return;
          }
          if (axis === 'vertical') {
            translateY.value = resistedDistance(event.translationY);
            translateX.value = 0;
            return;
          }
          translateX.value = 0;
          translateY.value = 0;
        })
        .onEnd((event) => {
          const message = lessonFor(
            event.translationX,
            event.translationY,
            event.velocityX,
            event.velocityY,
          );
          runOnJS(report)(message);
          translateX.value = withSpring(0, SNAP_SPRING);
          translateY.value = withSpring(0, SNAP_SPRING);
        }),
    [report, translateX, translateY],
  );

  const padStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }],
  }));

  if (!visible) {
    return null;
  }

  return (
    <View style={[styles.wrap, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <AppText variant="caption" color="muted">
        Left shortens. Right moves on. Up saves. Down shows the source. A diagonal drag does nothing.
      </AppText>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.pad, padStyle, { backgroundColor: colors.sage }]}>
          <AppText variant="label" accessibilityLiveRegion="polite" style={styles.lesson}>
            {lesson}
          </AppText>
        </Animated.View>
      </GestureDetector>
      <Button label="Dismiss" variant="ghost" accessibilityHint="Hides the swipe example" onPress={dismiss} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.md,
  },
  pad: {
    minHeight: spacing.touchTarget * 2,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  lesson: {
    textAlign: 'center',
  },
});
