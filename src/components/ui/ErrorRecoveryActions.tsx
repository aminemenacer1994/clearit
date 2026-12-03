import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import type { StuckErrorKind } from '@/stuck/types';
import { spacing } from '@/theme';

type ErrorRecoveryActionsProps = {
  showLibrary?: boolean;
  showHome?: boolean;
  showBack?: boolean;
  backLabel?: string;
  libraryLabel?: string;
  homeLabel?: string;
  documentId?: string | null;
  errorKind?: StuckErrorKind;
  onRetry?: () => void;
};

/** Primary recovery paths for blocking error states (four-question: exit + what next). */
export function ErrorRecoveryActions({
  showLibrary = false,
  showHome = false,
  showBack = true,
  backLabel = 'Go back',
  libraryLabel = 'Open library',
  homeLabel = 'Home',
  documentId,
  errorKind = 'unavailable',
  onRetry,
}: ErrorRecoveryActionsProps) {
  return (
    <View style={styles.stack}>
      <StuckAssistTrigger
        context={{ surface: 'error', documentId, errorKind }}
        variant="secondary"
        onRetry={onRetry}
      />
      {showLibrary ? (
        <Button label={libraryLabel} variant="secondary" onPress={() => router.push('/library')} />
      ) : null}
      {showHome ? (
        <Button label={homeLabel} variant="secondary" onPress={() => router.navigate('/')} />
      ) : null}
      {showBack ? <Button label={backLabel} variant="ghost" onPress={() => router.back()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
    alignSelf: 'stretch',
  },
});