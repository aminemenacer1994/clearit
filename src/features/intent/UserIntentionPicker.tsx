import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { USER_INTENTIONS, intentionQuestion } from '@/intent/catalog';
import type { UserIntentionId } from '@/intent/types';
import { radius, spacing, useTheme } from '@/theme';

type UserIntentionPickerProps = {
  value: UserIntentionId | null;
  onChange: (next: UserIntentionId | null) => void;
  compact?: boolean;
};

export function UserIntentionPicker({ value, onChange, compact = false }: UserIntentionPickerProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="What are you trying to do?">
      {!compact ? (
        <AppText variant="sectionTitle">What are you trying to do?</AppText>
      ) : (
        <AppText variant="label">Your intention</AppText>
      )}
      <AppText variant="caption" color="muted">
        Optional. You can change this while you review, or continue without choosing.
      </AppText>
      <View style={styles.options}>
        {USER_INTENTIONS.map((item) => {
          const selected = value === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={item.question}
              onPress={() => {
                onChange(selected ? null : item.id);
              }}
              style={[
                styles.option,
                {
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.sage : colors.surface,
                },
              ]}>
              <AppText variant={compact ? 'caption' : 'body'} color={selected ? 'text' : 'muted'}>
                {item.question}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {value ? (
        <AppText variant="caption" color="muted">
          Focus: {intentionQuestion(value)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  options: {
    gap: spacing.xs,
  },
  option: {
    borderWidth: 1,
    borderRadius: radius.card,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
});