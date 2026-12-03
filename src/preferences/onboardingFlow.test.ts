import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveOnboardingResume } from '@/preferences/onboardingFlow';

describe('resolveOnboardingResume', () => {
  it('sends completed users to home', () => {
    assert.deepEqual(resolveOnboardingResume(true, null), { kind: 'home' });
    assert.deepEqual(resolveOnboardingResume(true, 'demo'), { kind: 'home' });
  });

  it('resumes interrupted demo before welcome', () => {
    assert.deepEqual(resolveOnboardingResume(false, 'demo'), { kind: 'demo' });
  });

  it('starts at the interactive demo when onboarding is incomplete', () => {
    assert.deepEqual(resolveOnboardingResume(false, null), { kind: 'demo' });
    assert.deepEqual(resolveOnboardingResume(false, 'welcome'), { kind: 'demo' });
    assert.deepEqual(resolveOnboardingResume(false, 'demo'), { kind: 'demo' });
  });
});