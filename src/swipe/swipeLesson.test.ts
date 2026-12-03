import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  SWIPE_LESSON_STEPS,
  advanceSwipeLesson,
  skipSwipeLessonStep,
  swipeLessonFinished,
  swipeLessonStepAt,
} from '@/swipe/swipeLesson';

describe('swipe lesson progression', () => {
  it('walks through gestures in order', () => {
    let index = 0;
    for (const step of SWIPE_LESSON_STEPS) {
      assert.equal(swipeLessonStepAt(index)?.id, step.id);
      index = advanceSwipeLesson(index, step.intent);
    }
    assert.equal(index, SWIPE_LESSON_STEPS.length);
    assert.equal(swipeLessonFinished(index), true);
  });

  it('ignores intents that do not match the current step', () => {
    assert.equal(advanceSwipeLesson(0, 'bookmark'), 0);
    assert.equal(advanceSwipeLesson(1, 'simplify'), 1);
  });

  it('skip advances without a matching gesture', () => {
    assert.equal(skipSwipeLessonStep(0), 1);
    assert.equal(skipSwipeLessonStep(SWIPE_LESSON_STEPS.length - 1), SWIPE_LESSON_STEPS.length);
  });
});