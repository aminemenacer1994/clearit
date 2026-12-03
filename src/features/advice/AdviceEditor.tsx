import { StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { radius, spacing, textScaling, useTheme } from '@/theme';

type AdviceEditorProps = {
  summary: string;
  onSummary: (value: string) => void;
  reasoning: string;
  onReasoning: (value: string) => void;
  summaryLabel?: string;
};

export function AdviceEditor({
  summary,
  onSummary,
  reasoning,
  onReasoning,
  summaryLabel = 'Summary',
}: AdviceEditorProps) {
  const { colors } = useTheme();
  const inputStyle = [
    styles.input,
    { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
  ];

  return (
    <View style={styles.wrap}>
      <AppText variant="label">{summaryLabel}</AppText>
      <TextInput
        value={summary}
        onChangeText={onSummary}
        multiline
        placeholder="Summary you can edit"
        placeholderTextColor={colors.muted}
        accessibilityLabel={summaryLabel}
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={inputStyle}
      />
      <AppText variant="label">Your reasoning</AppText>
      <TextInput
        value={reasoning}
        onChangeText={onReasoning}
        multiline
        placeholder="What you are weighing, in your own words"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Your reasoning"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={inputStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 16,
    textAlignVertical: 'top',
  },
});
