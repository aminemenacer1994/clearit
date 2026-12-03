import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import { Button, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { WelcomeCardStack } from '@/features/onboarding/WelcomeCardStack';
import {
  writeOnboardingComplete,
  writeOnboardingStage,
} from '@/preferences/onboarding';
import { spacing } from '@/theme';

export function OnboardingScreen() {
  const [busy, setBusy] = useState(false);

  const finish = useCallback(async (href: '/' | '/capture') => {
    setBusy(true);
    try {
      await writeOnboardingComplete();
      router.replace(href);
    } finally {
      setBusy(false);
    }
  }, []);

  const startDemo = useCallback(async () => {
    setBusy(true);
    try {
      await writeOnboardingStage('demo');
      router.push('/onboarding/learn');
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const onBack = () => {
        void finish('/');
        return true;
      };
      const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => {
        sub.remove();
      };
    }, [finish]),
  );

  return (
    <Screen
      scroll
      footer={
        <View style={styles.actions}>
          <Button
            label={busy ? 'Opening…' : 'See how it works'}
            disabled={busy}
            accessibilityHint="Opens a short interactive example with swipes"
            onPress={() => {
              void startDemo();
            }}
          />
          <Button
            label="Capture my document"
            variant="ghost"
            disabled={busy}
            accessibilityHint="Skips the example and opens capture"
            onPress={() => {
              void finish('/capture');
            }}
          />
          <Button
            label="Skip to Home"
            variant="ghost"
            disabled={busy}
            onPress={() => {
              void finish('/');
            }}
          />
        </View>
      }>
      <View style={styles.top}>
        <AppText variant="label" color="primary" accessibilityRole="header">
          ClearIt
        </AppText>
      </View>

      <WelcomeCardStack />

      <View style={styles.copy}>
        <AppText variant="screenTitle" accessibilityRole="header">
          Life is complicated. Make it clearer.
        </AppText>
        <AppText variant="bodyLarge" color="muted">
          Letters, bills, contracts, and everyday information become simple swipe cards—one point at a time.
        </AppText>
      </View>

      <AppText variant="caption" color="muted" style={styles.privacy}>
        Documents stay on this device. No account required, and ClearIt does not send captures to an external AI
        service.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    paddingTop: spacing.sm,
  },
  copy: {
    gap: spacing.md,
  },
  privacy: {
    marginTop: spacing.md,
    maxWidth: 520,
  },
  actions: {
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
});