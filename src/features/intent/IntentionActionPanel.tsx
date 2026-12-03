import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { ContextualActionsBlock } from '@/features/intent/ContextualActionsBlock';
import { intentionQuestion } from '@/intent/catalog';
import type { IntentActionSpec, UserIntentionId } from '@/intent/types';
import type { DeckCard } from '@/swipe/types';
import { spacing } from '@/theme';

type IntentionActionPanelProps = {
  documentId: string | null;
  userIntention: UserIntentionId | null;
  forUser: IntentActionSpec[];
  suggested: IntentActionSpec[];
  cards?: DeckCard[];
  extraText?: string;
  phase?: 'reading' | 'complete';
  onDeckHint?: (actionId: IntentActionSpec['id']) => void;
  showJourneyOverview?: boolean;
};

export function IntentionActionPanel({
  documentId,
  userIntention,
  forUser,
  suggested,
  cards = [],
  extraText,
  phase = 'reading',
  onDeckHint,
  showJourneyOverview = true,
}: IntentionActionPanelProps) {
  if (!userIntention && forUser.length === 0 && suggested.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {userIntention ? (
        <View style={styles.block}>
          <AppText variant="label">For your intention</AppText>
          <AppText variant="caption" color="muted">
            {intentionQuestion(userIntention)}
          </AppText>
        </View>
      ) : null}
      <ContextualActionsBlock
        documentId={documentId}
        resolved={{ userIntention, suggestedIntentions: [], forUser, suggested }}
        cards={cards}
        extraText={extraText}
        phase={phase}
        onDeckHint={onDeckHint}
        showJourneyOverview={showJourneyOverview}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.lg,
  },
  block: {
    gap: spacing.sm,
  },
});