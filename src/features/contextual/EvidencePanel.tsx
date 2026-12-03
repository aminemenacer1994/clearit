import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import type { GroundedEvidence } from '@/contextual/types';
import { spacing } from '@/theme';

type EvidencePanelProps = {
  items: GroundedEvidence[];
  emptyLabel?: string;
};

export function EvidencePanel({ items, emptyLabel = 'No excerpts linked.' }: EvidencePanelProps) {
  if (items.length === 0) {
    return <AppText color="muted">{emptyLabel}</AppText>;
  }
  return (
    <View style={styles.wrap}>
      {items.map((item) => (
        <View key={item.id} style={styles.row}>
          <AppText variant="label">{item.label}</AppText>
          <AppText color="muted">{item.excerpt}</AppText>
          {item.uncertain ? (
            <AppText variant="caption" color="warning">
              Uncertain — verify in the original record.
            </AppText>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  row: {
    gap: spacing.xs,
  },
});