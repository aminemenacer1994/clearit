import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import type { SwipeIntent } from '@/swipe/types';
import { spacing } from '@/theme';

type SwipeAccessibilityControlsProps = {
  onIntent: (intent: SwipeIntent) => void;
  disabled?: boolean;
  canUndo: boolean;
};

const actions: { intent: SwipeIntent; label: string; hint: string }[] = [
  { intent: 'simplify', label: 'Simplify', hint: 'Shows a shorter version of this point' },
  { intent: 'understood', label: 'Understood', hint: 'Marks this point and moves to the next card' },
  { intent: 'bookmark', label: 'Bookmark', hint: 'Saves this point without leaving it' },
  { intent: 'evidence', label: 'Evidence', hint: 'Opens the source excerpt for this point' },
  { intent: 'details', label: 'Details', hint: 'Shows material facts for this point' },
];

export function SwipeAccessibilityControls({
  onIntent,
  disabled,
  canUndo,
}: SwipeAccessibilityControlsProps) {
  return (
    <View style={styles.wrap} accessibilityRole="toolbar">
      {actions.map((action) => (
        <Button
          key={action.intent}
          label={action.label}
          variant="secondary"
          compact
          disabled={disabled}
          accessibilityHint={action.hint}
          onPress={() => onIntent(action.intent)}
        />
      ))}
      <Button
        label="Undo"
        variant="ghost"
        compact
        disabled={disabled || !canUndo}
        accessibilityHint="Restores the previous card, wording, bookmark, and review status"
        onPress={() => onIntent('undo')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
