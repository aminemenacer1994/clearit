/* eslint-disable react-hooks/immutability, react-hooks/refs -- Reanimated shared values and RNGH handlers. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui/Text';
import { emptyFrameProfile, isFrameProfileJanky, recordFrameGap } from '@/swipe/frameBudget';
import {
  ADVANCE_SPRING,
  MAX_CARD_ROTATION,
  PAN_MIN_DISTANCE,
  RETURN_SPRING,
  SNAP_SPRING,
  SWIPE_DISTANCE,
  TAP_MAX_DISTANCE,
  decideAxis,
  isSystemGestureEdge,
  directionForRelease,
  meetsSwipeThreshold,
  resistedDistance,
  scrollCanConsume,
} from '@/swipe/gestureThresholds';
import {
  hapticForDirection,
  hapticForIntent,
  prefersReducedMotion,
  refreshReduceMotion,
  setReduceMotion,
} from '@/swipe/haptics';
import { SwipeDirectionLabels } from '@/swipe/SwipeDirectionLabels';
import { SwipeGestureCoach } from '@/swipe/SwipeGestureCoach';
import { SwipePointCard } from '@/swipe/SwipePointCard';
import { SwipeProgress } from '@/swipe/SwipeProgress';
import type { DeckCard, ExplanationLevel, SwipeDirection } from '@/swipe/types';
import { deckCardBackground, deckCardSurfaceKind } from '@/theme/cardSurface';
import { radius, spacing, useTheme } from '@/theme';

type LockedAxis = 'none' | 'horizontal' | 'vertical';

type SwipeDeckEngineProps = {
  card: DeckCard;
  explanation: string;
  level: ExplanationLevel;
  showDetails: boolean;
  bookmarked: boolean;
  upcoming: DeckCard[];
  progressCurrent: number;
  progressTotal: number;
  interactive: boolean;
  suspended: boolean;
  onSwipeCommit: (direction: SwipeDirection) => boolean;
  onTapDetails: () => void;
  onSnapBack: () => void;
  onInteractionStart: () => boolean;
  onInteractionEnd: () => void;
  showGestureCoach?: boolean;
  lessonCoach?: ReactNode;
};

export function SwipeDeckEngine({
  card,
  explanation,
  level,
  showDetails,
  bookmarked,
  upcoming,
  progressCurrent,
  progressTotal,
  interactive,
  suspended,
  onSwipeCommit,
  onTapDetails,
  onSnapBack,
  onInteractionStart,
  onInteractionEnd,
  showGestureCoach = true,
  lessonCoach,
}: SwipeDeckEngineProps) {
  const { width } = useWindowDimensions();
  const [screenReader, setScreenReader] = useState(false);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const concealed = useSharedValue(0);
  const chosenAxis = useSharedValue<LockedAxis>('none');
  const activeDirection = useSharedValue<'none' | SwipeDirection>('none');
  const dragProgress = useSharedValue(0);
  const crossed = useSharedValue(0);
  const locked = useSharedValue(0);
  const activated = useSharedValue(0);
  const tracking = useSharedValue(0);
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const epoch = useSharedValue(0);
  const profiling = useSharedValue(0);
  const profile = useSharedValue(emptyFrameProfile());
  const scrollOffset = useSharedValue(0);
  const scrollMax = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const layoutHeight = useSharedValue(0);

  const held = useRef(false);
  const interactiveRef = useRef(false);
  const onCommitRef = useRef(onSwipeCommit);
  const onTapRef = useRef(onTapDetails);
  const onSnapRef = useRef(onSnapBack);
  const onStartRef = useRef(onInteractionStart);
  const onEndRef = useRef(onInteractionEnd);

  interactiveRef.current = interactive && !suspended && !screenReader;
  onCommitRef.current = onSwipeCommit;
  onTapRef.current = onTapDetails;
  onSnapRef.current = onSnapBack;
  onStartRef.current = onInteractionStart;
  onEndRef.current = onInteractionEnd;

  const panEnabled = interactive && !suspended && !screenReader;

  useFrameCallback((frame) => {
    if (profiling.value !== 1) {
      return;
    }
    const gap = frame.timeSincePreviousFrame;
    if (gap == null) {
      return;
    }
    profile.value = recordFrameGap(profile.value, gap);
  }, true);

  const stopProfile = useCallback(() => {
    profiling.value = 0;
    const snapshot = profile.value;
    profile.value = emptyFrameProfile();
    if (__DEV__ && isFrameProfileJanky(snapshot)) {
      console.warn(
        `[swipe] ${snapshot.overBudget} of ${snapshot.count} frames exceeded 25ms (max ${snapshot.maxGapMs.toFixed(0)}ms)`,
      );
    }
  }, [profile, profiling]);

  useEffect(() => {
    let active = true;
    refreshReduceMotion()
      .then((enabled) => {
        if (active) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => undefined);
    AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (active) {
          setScreenReader(enabled);
        }
      })
      .catch(() => undefined);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    const reader = AccessibilityInfo.addEventListener('screenReaderChanged', (enabled) => {
      setScreenReader(enabled);
    });
    return () => {
      active = false;
      motion.remove();
      reader.remove();
    };
  }, []);

  const resetDrag = useCallback(() => {
    chosenAxis.value = 'none';
    activeDirection.value = 'none';
    dragProgress.value = 0;
    crossed.value = 0;
    activated.value = 0;
    tracking.value = 0;
  }, [activated, activeDirection, chosenAxis, crossed, dragProgress, tracking]);

  useEffect(() => {
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    translateX.value = 0;
    translateY.value = 0;
    concealed.value = 0;
    resetDrag();
  }, [card.id, concealed, resetDrag, translateX, translateY]);

  useEffect(() => {
    if (!suspended && !screenReader) {
      return;
    }
    epoch.value += 1;
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    translateX.value = 0;
    translateY.value = 0;
    concealed.value = 0;
    locked.value = 0;
    profiling.value = 0;
    resetDrag();
    if (held.current) {
      held.current = false;
      onEndRef.current();
    }
  }, [concealed, epoch, locked, profiling, resetDrag, screenReader, suspended, translateX, translateY]);

  const snapBack = useCallback(
    (announce: boolean) => {
      if (announce) {
        void hapticForIntent('snapBack');
      }
      onSnapRef.current();
      const token = epoch.value;
      const settle = () => {
        if (epoch.value !== token) {
          return;
        }
        locked.value = 0;
        resetDrag();
        stopProfile();
      };
      locked.value = 1;
      if (prefersReducedMotion()) {
        translateX.value = 0;
        translateY.value = 0;
        settle();
        return;
      }
      translateX.value = withSpring(0, SNAP_SPRING);
      translateY.value = withSpring(0, SNAP_SPRING, (finished) => {
        if (finished) {
          runOnJS(settle)();
        }
      });
    },
    [epoch, locked, resetDrag, stopProfile, translateX, translateY],
  );

  const resolveSwipe = useCallback(
    (dx: number, dy: number, vx: number, vy: number) => {
      const axis = chosenAxis.value;
      const didCross = crossed.value === 1;
      const commitAxis = axis === 'horizontal' || axis === 'vertical' ? axis : null;
      if (
        !interactiveRef.current ||
        !commitAxis ||
        !meetsSwipeThreshold(dx, dy, vx, vy, commitAxis)
      ) {
        snapBack(didCross);
        return;
      }

      const direction = directionForRelease(dx, dy, vx, vy, commitAxis);

      if (!onStartRef.current()) {
        snapBack(false);
        return;
      }

      held.current = true;
      locked.value = 1;
      const token = epoch.value;

      const finish = () => {
        if (!held.current || epoch.value !== token) {
          return;
        }
        held.current = false;
        cancelAnimation(translateX);
        cancelAnimation(translateY);
        if (direction === 'right') {
          concealed.value = 1;
        }
        translateX.value = 0;
        translateY.value = 0;
        resetDrag();
        const committed = onCommitRef.current(direction);
        onEndRef.current();
        locked.value = 0;
        if (!committed) {
          concealed.value = 0;
        }
        stopProfile();
      };

      if (prefersReducedMotion()) {
        finish();
        return;
      }

      if (direction !== 'right') {
        const velocity = commitAxis === 'horizontal' ? vx : vy;
        const spring = { ...RETURN_SPRING, velocity };
        const done = (finished?: boolean) => {
          if (finished && epoch.value === token) {
            runOnJS(finish)();
          }
        };
        if (commitAxis === 'horizontal') {
          translateY.value = 0;
          translateX.value = withSpring(0, spring, done);
        } else {
          translateX.value = 0;
          translateY.value = withSpring(0, spring, done);
        }
        return;
      }

      translateY.value = 0;
      translateX.value = withSpring(Math.abs(width), { ...ADVANCE_SPRING, velocity: vx }, (finished) => {
        if (finished && epoch.value === token) {
          runOnJS(finish)();
        }
      });
    },
    [chosenAxis, concealed, crossed, epoch, locked, resetDrag, snapBack, stopProfile, translateX, translateY, width],
  );

  const onScrollMetrics = useCallback(
    (metrics: { offset?: number; content?: number; layout?: number }) => {
      if (metrics.offset != null) {
        scrollOffset.value = metrics.offset;
      }
      if (metrics.content != null) {
        contentHeight.value = metrics.content;
      }
      if (metrics.layout != null) {
        layoutHeight.value = metrics.layout;
      }
      scrollMax.value = Math.max(0, contentHeight.value - layoutHeight.value);
    },
    [contentHeight, layoutHeight, scrollMax, scrollOffset],
  );

  const handleTap = useCallback(() => {
    if (!interactiveRef.current || locked.value === 1) {
      return;
    }
    onTapRef.current();
  }, [locked]);

  const { pan, scrollGesture } = useMemo(
    () => buildGestures({
      panEnabled,
      width,
      locked,
      activated,
      tracking,
      originX,
      originY,
      chosenAxis,
      activeDirection,
      dragProgress,
      crossed,
      translateX,
      translateY,
      profiling,
      profile,
      scrollOffset,
      scrollMax,
      resolveSwipe,
      handleTap,
    }),
    [
      activated,
      activeDirection,
      chosenAxis,
      crossed,
      dragProgress,
      handleTap,
      locked,
      originX,
      originY,
      panEnabled,
      profile,
      profiling,
      resolveSwipe,
      scrollMax,
      scrollOffset,
      tracking,
      translateX,
      translateY,
      width,
    ],
  );

  const cardStyle = useAnimatedStyle(() => {
    const rotate = (translateX.value / Math.max(width, 1)) * MAX_CARD_ROTATION;
    return {
      opacity: concealed.value === 1 ? 0 : 1,
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotate}deg` },
      ],
    };
  });

  const layers = [...upcoming].reverse();

  return (
    <View style={styles.deck}>
      {lessonCoach}
      {showGestureCoach ? <SwipeGestureCoach /> : null}
      <SwipeProgress current={progressCurrent} total={progressTotal} />
      <View style={styles.stage}>
        {layers.map((layer, index) => (
          <StackedCard
            key={layer.id}
            card={layer}
            depth={layers.length - index}
            activeDirection={activeDirection}
            dragProgress={dragProgress}
          />
        ))}
        <GestureDetector gesture={pan}>
          <Animated.View style={[styles.cardWrap, cardStyle]}>
            <SwipePointCard
              card={card}
              explanation={explanation}
              level={level}
              showDetails={showDetails}
              bookmarked={bookmarked}
              scrollGesture={scrollGesture}
              onScrollMetrics={onScrollMetrics}
            />
          </Animated.View>
        </GestureDetector>
        <SwipeDirectionLabels activeDirection={activeDirection} dragProgress={dragProgress} />
      </View>
    </View>
  );
}

function buildGestures(input: {
  panEnabled: boolean;
  width: number;
  locked: SharedValue<number>;
  activated: SharedValue<number>;
  tracking: SharedValue<number>;
  originX: SharedValue<number>;
  originY: SharedValue<number>;
  chosenAxis: SharedValue<LockedAxis>;
  activeDirection: SharedValue<'none' | SwipeDirection>;
  dragProgress: SharedValue<number>;
  crossed: SharedValue<number>;
  translateX: SharedValue<number>;
  translateY: SharedValue<number>;
  profiling: SharedValue<number>;
  profile: SharedValue<ReturnType<typeof emptyFrameProfile>>;
  scrollOffset: SharedValue<number>;
  scrollMax: SharedValue<number>;
  resolveSwipe: (dx: number, dy: number, vx: number, vy: number) => void;
  handleTap: () => void;
}): { pan: GestureType; scrollGesture: GestureType } {
  if (!input.panEnabled) {
    return {
      pan: Gesture.Pan().enabled(false),
      scrollGesture: Gesture.Native(),
    };
  }

  const pan = Gesture.Pan()
    .enabled(true)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .manualActivation(true)
    .onTouchesDown((event, manager) => {
      input.tracking.value = 0;
      input.activated.value = 0;
      if (input.locked.value === 1) {
        manager.fail();
        return;
      }
      const touch = event.allTouches[0];
      if (!touch || isSystemGestureEdge(touch.absoluteX, input.width)) {
        manager.fail();
        return;
      }
      input.tracking.value = 1;
      input.originX.value = touch.absoluteX;
      input.originY.value = touch.absoluteY;
    })
    .onTouchesMove((event, manager) => {
      if (input.locked.value === 1 || input.activated.value === 1 || input.tracking.value === 0) {
        return;
      }
      const touch = event.allTouches[0];
      if (!touch) {
        return;
      }
      const dx = touch.absoluteX - input.originX.value;
      const dy = touch.absoluteY - input.originY.value;
      if (Math.abs(dx) < PAN_MIN_DISTANCE && Math.abs(dy) < PAN_MIN_DISTANCE) {
        return;
      }
      const decision = decideAxis(dx, dy);
      if (decision === 'vertical' && scrollCanConsume(dy, input.scrollOffset.value, input.scrollMax.value)) {
        manager.fail();
        return;
      }
      if (decision === 'reject') {
        manager.fail();
        return;
      }
      if (decision === 'horizontal' || decision === 'vertical') {
        input.chosenAxis.value = decision;
        input.activated.value = 1;
        manager.activate();
      }
    })
    .onTouchesUp((event, manager) => {
      if (input.activated.value === 1) {
        manager.end();
        return;
      }
      if (input.tracking.value === 1 && input.locked.value === 0) {
        const touch = event.changedTouches[0];
        if (touch) {
          const dx = touch.absoluteX - input.originX.value;
          const dy = touch.absoluteY - input.originY.value;
          if (Math.hypot(dx, dy) <= TAP_MAX_DISTANCE) {
            runOnJS(input.handleTap)();
          }
        }
      }
      manager.fail();
    })
    .onTouchesCancelled((_event, manager) => {
      if (input.activated.value === 1) {
        manager.end();
        return;
      }
      manager.fail();
    })
    .onStart(() => {
      input.profiling.value = 1;
      input.profile.value = emptyFrameProfile();
      input.crossed.value = 0;
    })
    .onUpdate((event) => {
      if (input.locked.value === 1) {
        return;
      }
      const dx = event.absoluteX - input.originX.value;
      const dy = event.absoluteY - input.originY.value;
      if (input.chosenAxis.value === 'horizontal') {
        input.translateX.value = resistedDistance(dx);
        input.translateY.value = 0;
        const direction: SwipeDirection = dx < 0 ? 'left' : 'right';
        input.activeDirection.value = direction;
        const progress = Math.min(1, Math.abs(dx) / SWIPE_DISTANCE);
        input.dragProgress.value = progress;
        if (progress >= 1 && input.crossed.value === 0) {
          input.crossed.value = 1;
          runOnJS(hapticForDirection)(direction);
        }
        return;
      }
      if (input.chosenAxis.value === 'vertical') {
        input.translateY.value = resistedDistance(dy);
        input.translateX.value = 0;
        const direction: SwipeDirection = dy < 0 ? 'up' : 'down';
        input.activeDirection.value = direction;
        const progress = Math.min(1, Math.abs(dy) / SWIPE_DISTANCE);
        input.dragProgress.value = progress;
        if (progress >= 1 && input.crossed.value === 0) {
          input.crossed.value = 1;
          runOnJS(hapticForDirection)(direction);
        }
      }
    })
    .onEnd((event) => {
      const dx = event.absoluteX - input.originX.value;
      const dy = event.absoluteY - input.originY.value;
      runOnJS(input.resolveSwipe)(dx, dy, event.velocityX, event.velocityY);
    })
    .onFinalize((_event, success) => {
      if (!success && input.locked.value === 0 && (input.translateX.value !== 0 || input.translateY.value !== 0)) {
        runOnJS(input.resolveSwipe)(0, 0, 0, 0);
      }
    });

  const scrollGesture = Gesture.Native()
    .onTouchesDown((event, manager) => {
      const touch = event.allTouches[0];
      if (!touch || isSystemGestureEdge(touch.absoluteX, input.width)) {
        manager.fail();
      }
    })
    .requireExternalGestureToFail(pan);

  return { pan, scrollGesture };
}

function StackedCard({
  card,
  depth,
  activeDirection,
  dragProgress,
}: {
  card: DeckCard;
  depth: number;
  activeDirection: SharedValue<'none' | SwipeDirection>;
  dragProgress: SharedValue<number>;
}) {
  const { colors } = useTheme();
  const cardBackground = deckCardBackground(deckCardSurfaceKind(card), colors);
  const style = useAnimatedStyle(() => {
    const lift = activeDirection.value === 'right' ? dragProgress.value : 0;
    const layer = Math.max(0, depth - lift);
    return {
      opacity: 1 - layer * 0.28,
      transform: [{ translateY: 8 + layer * 10 }, { scale: 1 - layer * 0.035 }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.stack, style, { backgroundColor: cardBackground, borderColor: colors.border }]}>
      <AppText variant="caption" color="muted">
        {card.category}
      </AppText>
      <AppText variant="label" numberOfLines={1}>
        {card.heading}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  deck: {
    flex: 1,
    minHeight: 360,
    gap: spacing.sm,
  },
  stage: {
    flex: 1,
    minHeight: 280,
  },
  cardWrap: {
    flex: 1,
    zIndex: 2,
  },
  stack: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 1,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.screen,
    gap: spacing.xs,
  },
});
