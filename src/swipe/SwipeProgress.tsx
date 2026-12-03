import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { spacing, useTheme } from '@/theme';

type SwipeProgressProps = {
  current: number;
  total: number;
};

type SwipeProgressCaptionProps = {
  current: number;
  total: number;
  completed?: boolean;
};

export function SwipeProgressCaption({ current, total, completed }: SwipeProgressCaptionProps) {
  if (total <= 0) {
    return (
      <AppText variant="caption" color="muted">
        No cards
      </AppText>
    );
  }

  return (
    <View style={styles.caption} accessibilityRole="text">
      <AppText variant="numeral" color="primary">
        {completed ? total : current}
      </AppText>
      <AppText variant="caption" color="muted">
        {completed ? ` of ${total} reviewed` : ` of ${total}`}
      </AppText>
    </View>
  );
}

/** Fixed track. It does not move with the card. */
export function SwipeProgress({ current, total }: SwipeProgressProps) {
  const { colors } = useTheme();
  const ratio = total <= 0 ? 0 : Math.min(1, Math.max(0, current / total));

  return (
    <View style={styles.wrap}>
      {total > 0 ? <SwipeProgressCaption current={current} total={total} /> : null}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.track, { backgroundColor: colors.sage }]}>
        <View style={[styles.fill, { backgroundColor: colors.primary, width: `${ratio * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.xs,
  },
  track: {
    height: spacing.sm,
    borderRadius: spacing.xs,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
  },
});