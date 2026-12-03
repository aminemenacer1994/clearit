import { router, useFocusEffect } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { Button, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { OnboardingFirstValueMoment } from '@/features/onboarding/OnboardingFirstValueMoment';
import { onboardingBroadbandCards } from '@/fixtures/onboardingBroadband';
import {
  writeOnboardingComplete,
  writeOnboardingStage,
} from '@/preferences/onboarding';
import { SwipeProgressCaption } from '@/swipe/SwipeProgress';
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
import { SwipeEvidenceSheet } from '@/swipe/SwipeEvidenceSheet';
import { SwipeLessonCoach } from '@/swipe/SwipeLessonCoach';
import {
  advanceSwipeLesson,
  skipSwipeLessonStep,
  swipeLessonFinished,
  swipeLessonStepAt,
} from '@/swipe/swipeLesson';
import type { SwipeDirection, SwipeIntent } from '@/swipe/types';
import { useDeckController } from '@/swipe/useDeckController';
import { spacing } from '@/theme';

export function LearnBySwipingScreen() {
  useEffect(() => {
    void writeOnboardingStage('demo');
  }, []);

  const [lessonIndex, setLessonIndex] = useState(0);
  const lessonDone = swipeLessonFinished(lessonIndex);
  const lessonStep = swipeLessonStepAt(lessonIndex);

  const { state, hold, commitHeld, release, dismissEvidence } = useDeckController({
    cards: onboardingBroadbandCards,
  });

  const card = getCurrentCard(state.cards, state.snapshot);
  const level = card ? getExplanationLevel(state.snapshot, card.id) : 0;
  const explanation = card ? getExplanationText(card, level) : '';
  const progressCount = getProgress(state.cards, state.snapshot);
  const upcoming = getUpcomingCards(state.cards, state.snapshot);
  const canReview =
    state.gesturesEnabled && !!card && !state.snapshot.completed && state.cards.length > 0;

  const bumpLesson = useCallback((intent: SwipeIntent) => {
    setLessonIndex((index) => advanceSwipeLesson(index, intent));
  }, []);

  const runIntent = useCallback(
    async (intent: SwipeIntent) => {
      if (!hold()) {
        return;
      }
      try {
        if (commitHeld(intent)) {
          await hapticForIntent(intent);
          bumpLesson(intent);
        }
      } finally {
        release();
      }
    },
    [bumpLesson, commitHeld, hold, release],
  );

  const onSwipeCommit = useCallback(
    (direction: SwipeDirection) => {
      const intent = intentForDirection(direction);
      const committed = commitHeld(intent);
      if (committed) {
        void hapticForIntent(intent);
        bumpLesson(intent);
      }
      return committed;
    },
    [bumpLesson, commitHeld],
  );

  const onInteractionStart = useCallback(() => hold(), [hold]);

  const onInteractionEnd = useCallback(() => {
    release();
  }, [release]);

  const onTapDetails = useCallback(() => {
    void runIntent('details');
  }, [runIntent]);

  const onSnapBack = useCallback(() => {
    // Position reset only.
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

  const skipLessonStep = useCallback(() => {
    setLessonIndex((index) => skipSwipeLessonStep(index));
  }, []);

  const showLesson = !!card && !state.snapshot.completed && !lessonDone;

  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        skipOnboarding();
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => {
        sub.remove();
      };
    }, [skipOnboarding]),
  );

  const finished = state.snapshot.completed || lessonDone;

  return (
    <Screen
      scroll={finished}
      header={
        <Header
          title={finished ? 'Your example' : 'Broadband price rise'}
          subtitle={
            finished ? undefined : (
              <SwipeProgressCaption current={progressCount.current} total={progressCount.total} />
            )
          }
          leading={
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Skip to Home"
              accessibilityHint="Leaves the example without saving anything"
              onPress={() => {
                skipOnboarding();
              }}
            />
          }
          trailing={
            !finished ? (
              <View style={styles.headerActions}>
                {showLesson ? (
                  <Button label="Skip step" variant="ghost" compact onPress={skipLessonStep} />
                ) : null}
                <Button label="Skip" variant="ghost" compact onPress={skipOnboarding} />
              </View>
            ) : undefined
          }
        />
      }>
      {finished ? (
        <View style={styles.section}>
          <OnboardingFirstValueMoment
            onTryOwnDocument={() => {
              finishOnboarding('/capture');
            }}
            onGoHome={() => {
              finishOnboarding('/');
            }}
          />
        </View>
      ) : card ? (
        <View style={styles.section}>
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
            showGestureCoach={false}
            lessonCoach={
              showLesson && lessonStep ? (
                <SwipeLessonCoach step={lessonStep} finished={lessonDone} />
              ) : null
            }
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
        </View>
      ) : null}

      <SwipeEvidenceSheet
        card={card}
        visible={state.snapshot.evidenceOpen && !!card}
        emptyMessage="Nothing from the letter was kept for this point."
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
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    alignItems: 'center',
  },
});