import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import {
  buildRecordWhatThisMeans,
  buildWhatMatters,
  buildWhatThisMeans,
  identifyMissingInformation,
} from '@/intent/reviewSummary';
import type { ResolvedIntentActions } from '@/intent/resolve';
import type { DeckCard } from '@/swipe/types';
import { spacing } from '@/theme';

import { ContextualActionsBlock } from '@/features/intent/ContextualActionsBlock';

type DocumentReviewSummaryProps = {
  cards: DeckCard[];
  bookmarks: Record<string, boolean>;
  documentId: string | null;
  resolved: ResolvedIntentActions;
  extraText?: string;
  variant?: 'review-complete' | 'record';
  recordReviewStatus?: 'unreviewed' | 'reviewed' | 'mixed' | 'none';
  /** Optional controls such as mark finished or undo. */
  footer?: ReactNode;
};

export function DocumentReviewSummary({
  cards,
  bookmarks,
  documentId,
  resolved,
  extraText,
  variant = 'review-complete',
  recordReviewStatus = 'none',
  footer,
}: DocumentReviewSummaryProps) {
  const matters = buildWhatMatters(cards, bookmarks);
  const missing = identifyMissingInformation(cards, extraText);
  const meansCopy =
    variant === 'record' ? buildRecordWhatThisMeans(recordReviewStatus) : buildWhatThisMeans();

  return (
    <View style={styles.wrap}>
      <View style={styles.block}>
        <AppText variant="sectionTitle">What this means</AppText>
        <AppText color="muted">{meansCopy}</AppText>
      </View>
      <View style={styles.block}>
        <AppText variant="sectionTitle">What matters</AppText>
        <AppText color="muted">{matters.body}</AppText>
      </View>
      <View style={styles.block}>
        <AppText variant="sectionTitle">Here&apos;s what you can do next</AppText>
        {missing.length > 0 ? (
          <View style={styles.callout}>
            <AppText variant="label">More information would help</AppText>
            <AppText variant="caption" color="muted">
              {missing.length === 1
                ? `Look for: ${missing[0]}`
                : `Look for: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', …' : ''}`}
            </AppText>
          </View>
        ) : null}
        <ContextualActionsBlock documentId={documentId} resolved={resolved} cards={cards} extraText={extraText} />
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xl,
  },
  block: {
    gap: spacing.sm,
  },
  callout: {
    gap: spacing.xs,
  },
});