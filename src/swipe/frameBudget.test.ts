import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFrameProfile, isFrameProfileJanky, recordFrameGap } from '@/swipe/frameBudget';

describe('swipe frame budget', () => {
  it('ignores the idle gap before a drag and scores later frames', () => {
    let profile = recordFrameGap(emptyFrameProfile(), 500);
    assert.equal(profile.count, 0);
    profile = recordFrameGap(profile, 16);
    profile = recordFrameGap(profile, 32);
    assert.equal(profile.count, 2);
    assert.equal(profile.overBudget, 1);
    assert.equal(profile.maxGapMs, 32);
    assert.equal(isFrameProfileJanky(profile), false);
  });

  it('flags a drag that misses the frame budget', () => {
    let profile = emptyFrameProfile();
    for (let index = 0; index < 8; index += 1) {
      profile = recordFrameGap(profile, 40);
    }
    assert.equal(isFrameProfileJanky(profile), true);
  });
});
