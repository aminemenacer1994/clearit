import { StyleSheet, View } from 'react-native';

import { axisLabel } from '@/advice/decision';
import { DECISION_AXES, type DecisionOption } from '@/advice/types';
import { AppText } from '@/components/ui/Text';
import { spacing } from '@/theme';

type ComparisonTableProps = {
  options: DecisionOption[];
};

export function ComparisonTable({ options }: ComparisonTableProps) {
  return (
    <View accessibilityLabel="Comparison of confirmed facts" style={styles.table}>
      {DECISION_AXES.map((axis) => (
        <View key={axis} style={styles.row}>
          <AppText variant="label">{axisLabel(axis)}</AppText>
          {options.map((option) => {
            const cell = option.cells.find((item) => item.axis === axis);
            const known = cell?.known === true;
            return (
              <AppText key={option.id} color={known ? 'text' : 'warning'}>
                {option.label}: {cell?.display ?? 'Unknown'}
              </AppText>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    gap: spacing.md,
  },
  row: {
    gap: spacing.xs,
  },
});
