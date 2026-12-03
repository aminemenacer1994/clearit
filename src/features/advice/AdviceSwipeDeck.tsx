import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import {
  formatProgressLabel,
  getCurrentCard,
  getExplanationLevel,
  getExplanationText,
  getProgress,
  getUpcomingCards,
} from '@/swipe/deckSelectors';
import { intentForDirection } from '@/swipe/deckReducer';
import { hapticForIntent } from '@/swipe/haptics';
import { SwipeAccessibilityControls } from '@/swipe/SwipeAccessibilityControls';
import { SwipeDeckEngine } from '@/swipe/SwipeDeckEngine';
import { SwipeEvidenceSheet } from '@/swipe/SwipeEvidenceSheet';
import { useDeckController } from '@/swipe/useDeckController';
import type { DeckCard, DeckSnapshot, SwipeDirection, SwipeIntent } from '@/swipe/types';
import { spacing } from '@/theme';

type AdviceSwipeDeckProps = {
  title: string;
  subtitle: string;
  cards: DeckCard[];
  emptyTitle: string;
  emptyMessage: string;
  notice?: ReactNode;
  children?: ReactNode;
};

const openDetails: DeckSnapshot = {
  cardIndex: 0,
  explanationLevels: {},
  bookmarks: {},
  understood: {},
  detailsOpen: true,
  evidenceOpen: false,
  completed: false,
};

export function AdviceSwipeDeck({
  title,
  subtitle,
  cards,
  emptyTitle,
  emptyMessage,
  notice,
  children,
}: AdviceSwipeDeckProps) {
  const { state, hold, commitHeld, release, dismissEvidence } = useDeckController({
    cards,
    initialSnapshot: cards.length > 0 ? openDetails : undefined,
  });
  const card = getCurrentCard(state.cards, state.snapshot);
  const level = card ? getExplanationLevel(state.snapshot, card.id) : 0;
  const explanation = card ? getExplanationText(card, level) : '';
  const progressCount = getProgress(state.cards, state.snapshot);
  const upcoming = getUpcomingCards(state.cards, state.snapshot);
  const canReview =
    state.gesturesEnabled && !!card && !state.snapshot.completed && state.cards.length > 0;

  const runIntent = useCallback(
    async (intent: SwipeIntent) => {
      if (!hold()) {
        return;
      }
      try {
        if (commitHeld(intent)) {
          await hapticForIntent(intent);
        }
      } finally {
        release();
      }
    },
    [commitHeld, hold, release],
  );

  const onSwipeCommit = useCallback(
    (direction: SwipeDirection) => commitHeld(intentForDirection(direction)),
    [commitHeld],
  );

  return (
    <Screen
      header={
        <Header
          title={title}
          subtitle={
            state.cards.length > 0
              ? `${formatProgressLabel(state.cards, state.snapshot)} · ${subtitle}`
              : subtitle
          }
          leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
        />
      }>
      <View style={styles.section}>
        {notice}
        {cards.length === 0 ? (
          <EmptyState title={emptyTitle} message={emptyMessage} />
        ) : state.snapshot.completed ? (
          <View style={styles.section}>
            <AppText variant="title">You reached the end</AppText>
            <AppText color="muted">Reviewed means you have seen each card. It is not a conclusion.</AppText>
          </View>
        ) : card ? (
          <View style={styles.section}>
            <SwipeDeckEngine
              card={card}
              explanation={explanation}
              level={level}
              showDetails={state.snapshot.detailsOpen}
              bookmarked={state.snapshot.bookmarks[card.id] === true}
              upcoming={upcoming}
              progressCurrent={progressCount.current}
              progressTotal={progressCount.total}
              interactive={canReview && !state.snapshot.evidenceOpen}
              suspended={!state.gesturesEnabled || state.snapshot.evidenceOpen}
              onSwipeCommit={onSwipeCommit}
              onTapDetails={() => {
                void runIntent('details');
              }}
              onSnapBack={() => undefined}
              onInteractionStart={() => hold()}
              onInteractionEnd={() => release()}
            />
            <SwipeAccessibilityControls
              disabled={!canReview || state.busy}
              canUndo={state.undoStack.length > 0}
              onIntent={(intent) => {
                void runIntent(intent);
              }}
            />
          </View>
        ) : null}
        {children}
      </View>
      <SwipeEvidenceSheet
        card={card}
        visible={state.snapshot.evidenceOpen && !!card}
        emptyMessage="No excerpts linked."
        onClose={dismissEvidence}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    flex: 1,
    gap: spacing.md,
  },
});
