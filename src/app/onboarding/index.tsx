import { Redirect } from 'expo-router';

/** First-run users go straight to the interactive example; the welcome screen is not used. */
export default function OnboardingRoute() {
  return <Redirect href="/onboarding/learn" />;
}