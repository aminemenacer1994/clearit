import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { AppText } from '@/components/ui/Text';
import { radius, spacing, useTheme } from '@/theme';

type SwipeDirectionLabelsProps = {
  activeDirection: SharedValue<'none' | 'left' | 'right' | 'up' | 'down'>;
  dragProgress: SharedValue<number>;
};

const labels = {
  left: 'Simplify',
  right: 'Understood',
  up: 'Bookmark',
  down: 'Evidence',
} as const;

type Direction = keyof typeof labels;

type PillProps = {
  direction: Direction;
  tint: string;
  activeDirection: SharedValue<'none' | 'left' | 'right' | 'up' | 'down'>;
  dragProgress: SharedValue<number>;
};

function DirectionPill({ direction, tint, activeDirection, dragProgress }: PillProps) {
  const style = useAnimatedStyle(() => {
    const visible = activeDirection.value === direction ? dragProgress.value : 0;
    return {
      opacity: visible,
      transform: [{ scale: 0.94 + visible * 0.06 }],
    };
  });

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.pill, style, { backgroundColor: tint }]}>
      <AppText variant="label">{labels[direction]}</AppText>
    </Animated.View>
  );
}

export function SwipeDirectionLabels({ activeDirection, dragProgress }: SwipeDirectionLabelsProps) {
  const { colors } = useTheme();
  const tints = useMemo(
  () =>
    ({
      left: colors.mist,
      right: colors.sage,
      up: colors.frostedGreen,
      down: colors.neutralSurface,
    }) as const,
    [colors.frostedGreen, colors.mist, colors.neutralSurface, colors.sage],
  );

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.top}>
        <DirectionPill direction="up" tint={tints.up} activeDirection={activeDirection} dragProgress={dragProgress} />
      </View>
      <View style={styles.middle}>
        <DirectionPill
          direction="left"
          tint={tints.left}
          activeDirection={activeDirection}
          dragProgress={dragProgress}
        />
        <View style={styles.gap} />
        <DirectionPill
          direction="right"
          tint={tints.right}
          activeDirection={activeDirection}
          dragProgress={dragProgress}
        />
      </View>
      <View style={styles.bottom}>
        <DirectionPill
          direction="down"
          tint={tints.down}
          activeDirection={activeDirection}
          dragProgress={dragProgress}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'space-between',
    padding: spacing.screen,
  },
  top: {
    alignItems: 'center',
  },
  middle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bottom: {
    alignItems: 'center',
  },
  gap: {
    flex: 1,
  },
  pill: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: spacing.touchTarget,
    justifyContent: 'center',
  },
});