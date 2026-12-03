import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import {
  ONBOARDING_EXAMPLE_REMINDER,
  ONBOARDING_EXAMPLE_SUMMARY,
  onboardingExampleActionsAvailable,
  onboardingExampleReplyBody,
} from '@/fixtures/onboardingFirstValue';
import { radius, spacing, useTheme } from '@/theme';

type OnboardingFirstValueMomentProps = {
  onTryOwnDocument: () => void;
  onGoHome: () => void;
};

export function OnboardingFirstValueMoment({ onTryOwnDocument, onGoHome }: OnboardingFirstValueMomentProps) {
  const { colors } = useTheme();
  const [showReply, setShowReply] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const actions = onboardingExampleActionsAvailable();

  return (
    <View style={styles.root}>
      <AppText variant="title" accessibilityRole="header">
        {ONBOARDING_EXAMPLE_SUMMARY.headline}
      </AppText>
      <AppText color="muted">
        This summary comes from the broadband example you swiped through. It is not a real bill and nothing was saved to
        your library.
      </AppText>

      <View style={[styles.summary, { backgroundColor: colors.sage, borderColor: colors.border }]}>
        <AppText variant="sectionTitle" color="primary">
          Example summary
        </AppText>
        <AppText variant="caption" color="muted">
          Example output
        </AppText>
        <AppText color="primary">Additional monthly cost: {ONBOARDING_EXAMPLE_SUMMARY.additionalMonthlyCost}.</AppText>
        <AppText color="primary">Additional annual cost: {ONBOARDING_EXAMPLE_SUMMARY.additionalAnnualCost}.</AppText>
      </View>

      <AppText variant="cardTitle">What you could do next</AppText>
      <AppText variant="caption" color="muted">
        These buttons show how tools work. They do not create drafts, reminders, or records on your device.
      </AppText>

      {actions.reply ? (
        <Button
          label="Draft a response"
          variant="secondary"
          accessibilityHint="Shows an example reply for the broadband letter"
          onPress={() => {
            setShowReply(true);
          }}
        />
      ) : null}
      {actions.reminder ? (
        <Button
          label="Set a reminder"
          variant="secondary"
          accessibilityHint="Shows an example reminder for the broadband letter"
          onPress={() => {
            setShowReminder(true);
          }}
        />
      ) : null}

      <View style={styles.ctaBlock}>
        <Button
          label="Try it with my own document"
          accessibilityHint="Opens capture for photo, file, or pasted text"
          onPress={onTryOwnDocument}
        />
        <Button label="Go to Home" variant="ghost" onPress={onGoHome} />
      </View>

      <Sheet visible={showReply} title="Example draft" onClose={() => setShowReply(false)}>
        <AppText variant="caption" color="primary">
          Example only — not saved or sent
        </AppText>
        <AppText>{onboardingExampleReplyBody()}</AppText>
      </Sheet>

      <Sheet visible={showReminder} title="Example reminder" onClose={() => setShowReminder(false)}>
        <AppText variant="caption" color="primary">
          Example only — not saved
        </AppText>
        <AppText variant="label">Note</AppText>
        <AppText>{ONBOARDING_EXAMPLE_REMINDER.note}</AppText>
        <AppText variant="label">When</AppText>
        <AppText>{ONBOARDING_EXAMPLE_REMINDER.dueLabel}</AppText>
        <AppText color="muted">{ONBOARDING_EXAMPLE_REMINDER.disclaimer}</AppText>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: spacing.md,
  },
  ctaBlock: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  summary: {
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
});