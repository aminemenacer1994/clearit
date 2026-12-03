import * as SecureStore from 'expo-secure-store';

import type { OnboardingStage } from '@/preferences/onboardingFlow';

const COMPLETE_KEY = 'clearit.onboarding.complete';
const STAGE_KEY = 'clearit.onboarding.stage';

export async function readOnboardingComplete(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(COMPLETE_KEY);
  return raw === '1';
}

export async function writeOnboardingComplete(): Promise<void> {
  await SecureStore.setItemAsync(COMPLETE_KEY, '1');
  await SecureStore.deleteItemAsync(STAGE_KEY);
}

export async function readOnboardingStage(): Promise<OnboardingStage | null> {
  const raw = await SecureStore.getItemAsync(STAGE_KEY);
  if (raw === 'welcome' || raw === 'demo') {
    return raw;
  }
  return null;
}

export async function writeOnboardingStage(stage: OnboardingStage): Promise<void> {
  await SecureStore.setItemAsync(STAGE_KEY, stage);
}