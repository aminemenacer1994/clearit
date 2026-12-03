import { StyleSheet, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { DeckCard } from '@/swipe/types';
import { radius, spacing, useTheme } from '@/theme';

type SwipeEvidenceSheetProps = {
  card: DeckCard | null;
  visible: boolean;
  emptyMessage: string;
  onClose: () => void;
};

export function SwipeEvidenceSheet({ card, visible, emptyMessage, onClose }: SwipeEvidenceSheetProps) {
  const { colors } = useTheme();

  return (
    <Sheet visible={visible && !!card} title="From the document" onClose={onClose}>
      {card && card.evidence.length === 0 ? (
        <AppText color="muted">{emptyMessage}</AppText>
      ) : (
        card?.evidence.map((item) => (
          <View
            key={item.id}
            accessibilityLabel={`Excerpt from ${item.label}. ${item.detail}`}
            style={[styles.excerpt, { backgroundColor: colors.neutralSurface }]}>
            <AppText variant="caption" color="muted">
              {item.label}
            </AppText>
            <AppText>{item.detail}</AppText>
          </View>
        ))
      )}
      {card?.warnings.map((warning) => (
        <AppText key={warning} variant="caption" color="warning">
          {warning}
        </AppText>
      ))}
      <Button label="Close" variant="secondary" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  excerpt: {
    gap: spacing.xs,
    borderRadius: radius.button,
    padding: spacing.md,
  },
});