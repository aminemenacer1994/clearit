import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  decideAxis,
  directionForRelease,
  isSystemGestureEdge,
  meetsSwipeThreshold,
  resistedDistance,
  scrollCanConsume,
} from '@/swipe/gestureThresholds';

describe('swipe gesture decisions', () => {
  it('rejects diagonals and locks a clear axis', () => {
    assert.equal(decideAxis(4, 3), 'none');
    assert.equal(decideAxis(40, 40), 'reject');
    assert.equal(decideAxis(20, 18), 'reject');
    assert.equal(decideAxis(48, 10), 'horizontal');
    assert.equal(decideAxis(10, 48), 'vertical');
    assert.equal(decideAxis(40, 20), 'horizontal');
  });

  it('keeps system back edges free', () => {
    assert.equal(isSystemGestureEdge(8, 400), true);
    assert.equal(isSystemGestureEdge(120, 400), false);
    assert.equal(isSystemGestureEdge(380, 400), true);
  });

  it('lets a scroll consume vertical movement only when the text can move', () => {
    assert.equal(scrollCanConsume(-12, 0, 0), false);
    assert.equal(scrollCanConsume(-12, 0, 200), true);
    assert.equal(scrollCanConsume(12, 0, 200), false);
    assert.equal(scrollCanConsume(-12, 200, 200), false);
    assert.equal(scrollCanConsume(12, 80, 200), true);
  });

  it('follows the finger until the commit distance, then resists', () => {
    assert.equal(resistedDistance(40), 40);
    assert.equal(resistedDistance(-40), -40);
    assert.ok(resistedDistance(400) < 400);
    assert.ok(resistedDistance(400) > 0);
  });

  it('uses velocity when the finger has not travelled the full distance', () => {
    assert.equal(meetsSwipeThreshold(20, 0, 1000, 0, 'horizontal'), true);
    assert.equal(meetsSwipeThreshold(20, 0, 100, 0, 'horizontal'), false);
    assert.equal(directionForRelease(20, 0, -1000, 0, 'horizontal'), 'left');
    assert.equal(directionForRelease(120, 0, -1000, 0, 'horizontal'), 'right');
    assert.equal(directionForRelease(0, -20, 0, -1000, 'vertical'), 'up');
  });
});
