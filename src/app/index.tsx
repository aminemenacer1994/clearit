import { router } from 'expo-router';
import { useEffect, useState } from 'react';

import { HomeScreen } from '@/features/home/HomeScreen';
import { AppText } from '@/components/ui/Text';
import { Screen } from '@/components/ui';
import { readOnboardingComplete, readOnboardingStage } from '@/preferences/onboarding';
import { resolveOnboardingResume } from '@/preferences/onboardingFlow';

export default function HomeRoute() {
  const [gate, setGate] = useState<'loading' | 'home' | 'onboarding'>('loading');

  useEffect(() => {
    let cancelled = false;
    Promise.all([readOnboardingComplete(), readOnboardingStage()]).then(([complete, stage]) => {
      if (cancelled) {
        return;
      }
      const resume = resolveOnboardingResume(complete, stage);
      if (resume.kind === 'demo') {
        setGate('onboarding');
        router.replace('/onboarding/learn');
        return;
      }
      setGate('home');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (gate === 'loading') {
    return (
      <Screen>
        <AppText color="muted">Opening ClearIt…</AppText>
      </Screen>
    );
  }

  if (gate === 'onboarding') {
    return null;
  }

  return <HomeScreen />;
}