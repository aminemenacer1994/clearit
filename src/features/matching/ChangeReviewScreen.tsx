import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, EmptyState, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { StoredComparison } from '@/knowledge/recordMatching';
import { reviewDeck } from '@/matching/reviewDeck';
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
import type { DeckCard, DeckSnapshot, SwipeDirection, SwipeIntent } from '@/swipe/types';
import { useDeckController } from '@/swipe/useDeckController';
import { spacing } from '@/theme';

export function ChangeReviewScreen() {
  const params = useLocalSearchParams<{ scope: string; id: string }>();
  const scope = params.scope === 'document' ? 'document' : params.scope === 'relationship' ? 'relationship' : null;
  const id = typeof params.id === 'string' ? params.id : '';
  const [boot, setBoot] = useState<'loading' | 'ready' | 'error' | 'hidden'>('loading');
  const [comparison, setComparison] = useState<StoredComparison | null>(null);
  const knowledgeRef = useRef<PersonalKnowledge | null>(null);

  useEffect(() => {
    if (!scope || !id) {
      return;
    }
    let cancelled = false;
    let close: (() => Promise<void>) | null = null;
    openKnowledgeEngine()
      .then(async (opened) => {
        close = opened.close;
        const stored = await opened.knowledge.matching().comparison(scope, id);
        if (cancelled) {
          await opened.close();
          return;
        }
        knowledgeRef.current = opened.knowledge;
        setComparison(stored);
        setBoot(stored ? 'ready' : 'hidden');
      })
      .catch(() => {
        if (!cancelled) {
          setBoot('error');
        }
      });
    return () => {
      cancelled = true;
      knowledgeRef.current = null;
      void close?.();
    };
  }, [id, scope]);

  const acknowledge = useCallback(async () => {
    const knowledge = knowledgeRef.current;
    if (!knowledge || !comparison) {
      return;
    }
    await knowledge
      .matching()
      .acknowledge(
        comparison.scope,
        comparison.report.fingerprint,
        comparison.previous.versionId,
        comparison.current.versionId,
      );
    setComparison({ ...comparison, acknowledged: true });
  }, [comparison]);

  if (!scope || !id) {
    return (
      <Screen
        header={
          <Header
            title="Changes"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <EmptyState
          title="Comparison is waiting"
          message="Confirm the relationship in the library before these records are compared. Both records stay separate."
        />
      </Screen>
    );
  }

  if (boot === 'loading') {
    return (
      <Screen header={<Header title="Changes" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <AppText color="muted">Opening the saved comparison…</AppText>
      </Screen>
    );
  }

  if (boot === 'error') {
    return (
      <Screen header={<Header title="Changes" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="Comparison is unavailable"
          message="The local records could not be opened."
          action={<ErrorRecoveryActions showLibrary showHome />}
        />
      </Screen>
    );
  }

  if (!comparison || !scope) {
    return (
      <Screen
        header={
          <Header
            title="Changes"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <EmptyState
          title="Comparison is waiting"
          message="Confirm the relationship in the library before these records are compared. Both records stay separate."
        />
      </Screen>
    );
  }

  const cards = reviewDeck(comparison.report, comparison.actions);
  const material = comparison.report.changes.filter((change) => change.material);
  const withheld = comparison.report.changes.filter((change) => !change.material);

  return (
    <Screen
      header={
        <Header
          title="Previous and current"
          subtitle={comparison.acknowledged ? 'Already reviewed on this device' : 'Material differences'}
          leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
        />
      }>
      <AppText numberOfLines={2}>
        Previous: {comparison.previous.title}. Current: {comparison.current.title}.
      </AppText>
      {material.map((change) => (
        <AppText key={change.key} color="warning" numberOfLines={3}>
          {change.reason} Evidence: {change.previousText ?? 'Not recorded'} → {change.currentText ?? 'Not recorded'}.
        </AppText>
      ))}
      {withheld.length > 0 ? (
        <AppText color="muted" numberOfLines={2}>
          {withheld.length === 1 ? withheld[0]?.reason : `${withheld.length} values were left uncompared.`}
        </AppText>
      ) : null}
      {cards.length > 0 ? (
        <ReviewDeck cards={cards} onCompleted={() => void acknowledge()} />
      ) : (
        <AppText color="muted">No material difference was found between these versions.</AppText>
      )}
      <View style={styles.actions}>
        <Button
          label="Mark reviewed"
          variant="secondary"
          onPress={() => {
            void acknowledge().then(() => router.back());
          }}
        />
        {scope === 'relationship' ? (
          <Button
            label="Unlink records"
            variant="ghost"
            onPress={() => {
              void knowledgeRef.current
                ?.matching()
                .unlink(id)
                .then(() => router.back());
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function ReviewDeck({ cards, onCompleted }: { cards: DeckCard[]; onCompleted: () => void }) {
  const finished = useRef(false);
  const onSnapshot = useCallback(
    (snapshot: DeckSnapshot) => {
      if (!snapshot.completed || finished.current) {
        return;
      }
      finished.current = true;
      onCompleted();
    },
    [onCompleted],
  );
  const { state, hold, commitHeld, release, dismissEvidence } = useDeckController({ cards, onSnapshot });
  const card = getCurrentCard(state.cards, state.snapshot);
  const level = card ? getExplanationLevel(state.snapshot, card.id) : 0;
  const explanation = card ? getExplanationText(card, level) : '';
  const progress = formatProgressLabel(state.cards, state.snapshot);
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

  return (
    <View style={styles.deck}>
      <AppText variant="caption" color="muted">
        Change review · {progress}
      </AppText>
      {state.snapshot.completed ? (
        <AppText color="muted">This comparison will not be raised again unless the recorded values change.</AppText>
      ) : card ? (
        <View style={styles.deck}>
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
            onSwipeCommit={(direction: SwipeDirection) => commitHeld(intentForDirection(direction))}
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
      <SwipeEvidenceSheet
        card={card}
        visible={state.snapshot.evidenceOpen && !!card}
        emptyMessage="Nothing from the document was kept for this point."
        onClose={dismissEvidence}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: spacing.sm,
  },
  deck: {
    flex: 1,
    gap: spacing.sm,
  },
});
