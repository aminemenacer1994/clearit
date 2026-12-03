import type { SwipeIntent } from '@/swipe/types';

export type SwipeLessonGesture = 'simplify' | 'bookmark' | 'evidence' | 'understood';

export type SwipeLessonStep = {
  id: SwipeLessonGesture;
  instruction: string;
  intent: SwipeIntent;
  direction: 'left' | 'up' | 'down' | 'right';
};

export const SWIPE_LESSON_STEPS: SwipeLessonStep[] = [
  {
    id: 'simplify',
    direction: 'left',
    instruction: 'Swipe left to shorten the wording.',
    intent: 'simplify',
  },
  {
    id: 'bookmark',
    direction: 'up',
    instruction: 'Swipe up to bookmark this point.',
    intent: 'bookmark',
  },
  {
    id: 'evidence',
    direction: 'down',
    instruction: 'Swipe down to inspect the source excerpt.',
    intent: 'evidence',
  },
  {
    id: 'understood',
    direction: 'right',
    instruction: 'Swipe right when you understand.',
    intent: 'understood',
  },
];

export function swipeLessonStepAt(index: number): SwipeLessonStep | null {
  return SWIPE_LESSON_STEPS[index] ?? null;
}

export function advanceSwipeLesson(index: number, intent: SwipeIntent): number {
  const step = swipeLessonStepAt(index);
  if (!step || step.intent !== intent) {
    return index;
  }
  return Math.min(index + 1, SWIPE_LESSON_STEPS.length);
}

export function skipSwipeLessonStep(index: number): number {
  return Math.min(index + 1, SWIPE_LESSON_STEPS.length);
}

export function swipeLessonFinished(index: number): boolean {
  return index >= SWIPE_LESSON_STEPS.length;
}