import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { writeOnboardingComplete, writeOnboardingStage } from '@/preferences/onboarding';

import { Button, EmptyState, ErrorState, Header, HeaderBackButton, IconButton, LoadingState, Screen } from '@/components/ui';
import { persistSampleProgress, prepareSampleDeck } from '@/knowledge/sampleDeck';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { AppText } from '@/components/ui/Text';
import { sampleDeckCards } from '@/fixtures/deck';
import {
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
import { SwipeProgressCaption } from '@/swipe/SwipeProgress';
import { SwipeEvidenceSheet } from '@/swipe/SwipeEvidenceSheet';
import type { DeckCard, DeckSnapshot, SwipeDirection, SwipeIntent } from '@/swipe/types';
import { useDeckController } from '@/swipe/useDeckController';
import { DocumentReviewSummary } from '@/features/intent/DocumentReviewSummary';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import { UserIntentionPicker } from '@/features/intent/UserIntentionPicker';
import { inferSuggestedIntentions } from '@/intent/infer';
import { readDocumentIntention, writeDocumentIntention, writeSessionIntention } from '@/intent/persistence';
import { resolveIntentActions } from '@/intent/resolve';
import type { UserIntentionId } from '@/intent/types';
import { spacing } from '@/theme';

export function DeckScreen() {
  const params = useLocalSearchParams<{ onboarding?: string }>();
  const onboardingMode = params.onboarding === 'flow' ? 'flow' : params.onboarding === 'replay' ? 'replay' : 'off';
  const [boot, setBoot] = useState<'loading' | 'ready' | 'error'>('loading');
  const [initialSnapshot, setInitialSnapshot] = useState<DeckSnapshot | undefined>(undefined);
  const documentId = useRef<string | null>(null);
  const [activeDocumentId, setActiveDocumentId] = useState<string | null>(null);
  const knowledgeRef = useRef<PersonalKnowledge | null>(null);
  const closeRef = useRef<(() => Promise<void>) | null>(null);
  const saveQueue = useRef(Promise.resolve());

  const loadDeck = useCallback(() => {
    let cancelled = false;
    openKnowledgeEngine()
      .then(async (opened) => {
        const prepared = await prepareSampleDeck(opened.knowledge, sampleDeckCards);
        if (cancelled) {
          await opened.close();
          return;
        }
        knowledgeRef.current = opened.knowledge;
        closeRef.current = opened.close;
        documentId.current = prepared.documentId;
        setActiveDocumentId(prepared.documentId);
        setInitialSnapshot(prepared.snapshot);
        setBoot('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setBoot('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => loadDeck(), [loadDeck]);

  useEffect(() => {
    return () => {
      void saveQueue.current.then(() => closeRef.current?.());
    };
  }, []);

  const onSnapshot = useCallback((snapshot: DeckSnapshot, reason: 'change' | 'background') => {
    const knowledge = knowledgeRef.current;
    const id = documentId.current;
    if (!knowledge || !id) {
      return;
    }
    const status = snapshot.completed ? 'completed' : reason === 'background' ? 'interrupted' : 'active';
    saveQueue.current = saveQueue.current
      .then(() => persistSampleProgress(knowledge, id, snapshot, status))
      .catch(() => undefined);
  }, []);

  if (boot === 'loading') {
    return (
      <Screen header={<Header title="Example" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <LoadingState message="Opening the example…" />
      </Screen>
    );
  }

  if (boot === 'error') {
    return (
      <Screen header={<Header title="Example" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="The example is unavailable"
          message="It could not be opened on this device. Nothing was sent away."
          action={
            <View style={styles.recovery}>
              <Button
                label="Try again"
                onPress={() => {
                  setBoot('loading');
                  loadDeck();
                }}
              />
              <Button label="Home" variant="ghost" onPress={() => router.navigate('/')} />
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <DeckSession
      title="Example"
      cards={sampleDeckCards}
      documentId={activeDocumentId}
      initialSnapshot={initialSnapshot}
      onSnapshot={onSnapshot}
      sampleMode
      onboardingMode={onboardingMode}
    />
  );
}

export function DeckSession({
  title,
  cards,
  documentId,
  initialSnapshot,
  onSnapshot,
  sampleMode = false,
  onboardingMode = 'off',
}: {
  title: string;
  cards: DeckCard[];
  documentId: string | null;
  initialSnapshot?: DeckSnapshot;
  onSnapshot: (snapshot: DeckSnapshot, reason: 'change' | 'background') => void;
  sampleMode?: boolean;
  onboardingMode?: 'off' | 'flow' | 'replay';
}) {
  const flowOnboarding = onboardingMode === 'flow';
  const [userIntention, setUserIntention] = useState<UserIntentionId | null>(null);

  useEffect(() => {
    if (!documentId) {
      return;
    }
    let cancelled = false;
    void readDocumentIntention(documentId).then((stored) => {
      if (!cancelled) {
        setUserIntention(stored);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const onIntentionChange = useCallback(
    (next: UserIntentionId | null) => {
      setUserIntention(next);
      void writeSessionIntention(next);
      if (documentId) {
        void writeDocumentIntention(documentId, next);
      }
    },
    [documentId],
  );

  const suggestedIntentions = inferSuggestedIntentions({ cards });
  const resolvedActions = resolveIntentActions({
    userIntention,
    suggestedIntentions,
    cards,
  });

  const { state, hold, commitHeld, release, dismissEvidence } = useDeckController({
    cards,
    initialSnapshot,
    onSnapshot,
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

  const onInteractionStart = useCallback(() => hold(), [hold]);

  const onInteractionEnd = useCallback(() => {
    release();
  }, [release]);

  const onTapDetails = useCallback(() => {
    void runIntent('details');
  }, [runIntent]);

  const onSnapBack = useCallback(() => {
    // Position reset only; no state mutation.
  }, []);

  const onAccessibilityIntent = useCallback(
    (intent: SwipeIntent) => {
      void runIntent(intent);
    },
    [runIntent],
  );

  const skipOnboarding = useCallback(() => {
    void writeOnboardingComplete().then(() => {
      router.replace('/');
    });
  }, []);

  const finishOnboarding = useCallback((href: '/' | '/capture') => {
    void writeOnboardingComplete().then(() => {
      router.replace(href);
    });
  }, []);

  const leaveDemoToWelcome = useCallback(() => {
    void writeOnboardingStage('welcome').then(() => {
      router.replace('/onboarding');
    });
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!flowOnboarding) {
        return undefined;
      }
      const onBack = () => {
        if (state.snapshot.completed) {
          skipOnboarding();
          return true;
        }
        leaveDemoToWelcome();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => {
        sub.remove();
      };
    }, [flowOnboarding, leaveDemoToWelcome, skipOnboarding, state.snapshot.completed]),
  );

  return (
    <Screen
      header={
        <Header
          title={title}
          subtitle={
            <SwipeProgressCaption
              current={progressCount.current}
              total={progressCount.total}
              completed={state.snapshot.completed}
            />
          }
          leading={
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel={flowOnboarding ? 'Back to welcome' : 'Back to home'}
              onPress={() => {
                if (flowOnboarding) {
                  leaveDemoToWelcome();
                  return;
                }
                router.back();
              }}
            />
          }
          trailing={
            flowOnboarding && !state.snapshot.completed ? (
              <Button label="Skip" variant="ghost" onPress={skipOnboarding} />
            ) : undefined
          }
        />
      }>
      {state.cards.length === 0 ? (
        <EmptyState
          title="Nothing to read"
          message="This document has no points yet."
          action={<Button label="Back home" onPress={() => router.replace('/')} />}
        />
      ) : state.snapshot.completed ? (
        <View style={styles.section}>
          {flowOnboarding ? (
            <>
              <DocumentReviewSummary
                cards={state.cards}
                bookmarks={state.snapshot.bookmarks}
                documentId={documentId}
                resolved={resolvedActions}
                footer={
                  <>
                    <Button
                      label="Capture my document"
                      accessibilityHint="Opens capture for your own document"
                      onPress={() => {
                        finishOnboarding('/capture');
                      }}
                    />
                    <Button
                      label="Go to Home"
                      variant="secondary"
                      onPress={() => {
                        finishOnboarding('/');
                      }}
                    />
                  </>
                }
              />
            </>
          ) : (
            <DocumentReviewSummary
              cards={state.cards}
              bookmarks={state.snapshot.bookmarks}
              documentId={documentId}
              resolved={resolvedActions}
              footer={
                <>
                  {documentId ? <MarkResolvedButton documentId={documentId} /> : null}
                  {!sampleMode && documentId ? (
                    <StuckAssistTrigger
                      context={{
                        surface: 'deck-summary',
                        documentId,
                        explanationLevel: level,
                        cardId: card?.id,
                      }}
                      onDeckIntent={onAccessibilityIntent}
                    />
                  ) : null}
                  <Button
                    label="Undo last point"
                    variant="ghost"
                    disabled={state.undoStack.length === 0}
                    onPress={() => onAccessibilityIntent('undo')}
                  />
                </>
              }
            />
          )}
        </View>
      ) : card ? (
        <View style={styles.section}>
          {documentId && !sampleMode ? (
            <UserIntentionPicker compact value={userIntention} onChange={onIntentionChange} />
          ) : null}
          {state.lastFeedback ? (
            <AppText variant="caption" color="muted" accessibilityLiveRegion="polite">
              {state.lastFeedback}
            </AppText>
          ) : null}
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
            onTapDetails={onTapDetails}
            onSnapBack={onSnapBack}
            onInteractionStart={onInteractionStart}
            onInteractionEnd={onInteractionEnd}
          />
          <SwipeAccessibilityControls
            disabled={!canReview || state.busy}
            canUndo={state.undoStack.length > 0}
            onIntent={onAccessibilityIntent}
          />
          {!sampleMode && documentId ? (
            <StuckAssistTrigger
              context={{
                surface: 'deck',
                documentId,
                cardId: card.id,
                explanationLevel: level,
              }}
              onDeckIntent={onAccessibilityIntent}
            />
          ) : null}
        </View>
      ) : null}

      <SwipeEvidenceSheet
        card={card}
        visible={state.snapshot.evidenceOpen && !!card}
        emptyMessage={
          sampleMode ? 'This example point has no source lines.' : 'Nothing from the document was kept for this point.'
        }
        onClose={dismissEvidence}
      />

    </Screen>
  );
}

function MarkResolvedButton({ documentId }: { documentId: string }) {
  const [note, setNote] = useState<string | null>(null);
  return (
  <>
    <Button
      label="Mark as finished"
      variant="secondary"
      accessibilityHint="Finishes points you already marked as clear. Reading a point does not finish it by itself."
      onPress={() => {
        void openKnowledgeEngine()
          .then(async (opened) => {
            const count = await opened.knowledge.markReviewedCardsResolved(documentId);
            setNote(
              count > 0
                ? `${count} point${count === 1 ? '' : 's'} marked finished.`
                : 'No points were waiting to be marked finished.',
            );
            await opened.close();
          })
          .catch(() => {
            setNote('This could not be updated on this device.');
          });
      }}
    />
    {note ? <AppText color="muted">{note}</AppText> : null}
  </>
  );
}

const styles = StyleSheet.create({
  section: {
    flex: 1,
    gap: spacing.xl,
    paddingTop: spacing.sm,
  },
  block: {
    gap: spacing.sm,
  },
  recovery: {
    gap: spacing.sm,
    alignSelf: 'stretch',
  },
});