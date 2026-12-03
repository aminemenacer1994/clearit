import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createCommitGate } from '@/swipe/commitGate';

describe('swipe commit gate', () => {
  it('blocks a second hold until release', () => {
    const gate = createCommitGate();
    assert.equal(gate.hold(), true);
    assert.equal(gate.hold(), false);
    assert.equal(gate.isHeld(), true);
    gate.release();
    assert.equal(gate.hold(), true);
  });
});
