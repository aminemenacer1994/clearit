import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ONBOARDING_EXAMPLE_SUMMARY,
  onboardingExampleActionsAvailable,
  onboardingExampleReplyBody,
} from '@/fixtures/onboardingFirstValue';

describe('onboarding first value fixtures', () => {
  it('shows the concise cost summary from the broadband example', () => {
    assert.equal(ONBOARDING_EXAMPLE_SUMMARY.headline, "That's much clearer.");
    assert.equal(ONBOARDING_EXAMPLE_SUMMARY.additionalMonthlyCost, 'GBP 5');
    assert.match(ONBOARDING_EXAMPLE_SUMMARY.additionalAnnualCost, /GBP 60/);
  });

  it('builds a local-only example reply', () => {
    const body = onboardingExampleReplyBody();
    assert.match(body, /not been sent/i);
    assert.match(body, /renewal|£29|£24/i);
  });

  it('offers reply and reminder examples when those features exist', () => {
    const actions = onboardingExampleActionsAvailable();
    assert.equal(actions.reply, true);
    assert.equal(actions.reminder, true);
  });
});