import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isUserFacingPaywallEnabled,
  isUserFacingSubscriptionPromptEnabled,
  releaseFlags,
} from '@/config/release';

describe('releaseFlags', () => {
  it('keeps user-facing paywalls and subscription prompts off by default', () => {
    assert.equal(releaseFlags.userFacingPaywalls, false);
    assert.equal(releaseFlags.userFacingSubscriptionPrompts, false);
    assert.equal(isUserFacingPaywallEnabled(), false);
    assert.equal(isUserFacingSubscriptionPromptEnabled(), false);
  });
});