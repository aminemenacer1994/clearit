export type OnboardingStage = 'welcome' | 'demo';

export type OnboardingResume = { kind: 'home' } | { kind: 'demo' };

/** Pure routing helper for interrupted first-run onboarding. */
export function resolveOnboardingResume(complete: boolean, stage: OnboardingStage | null): OnboardingResume {
  if (complete) {
    return { kind: 'home' };
  }
  if (stage === 'welcome') {
    return { kind: 'demo' };
  }
  return { kind: 'demo' };
}