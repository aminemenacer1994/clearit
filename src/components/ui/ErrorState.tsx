import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { spacing, useTheme } from '@/theme';

type ErrorStateProps = {
  title: string;
  message: string;
  action?: ReactNode;
};

export function ErrorState({ title, message, action }: ErrorStateProps) {
  const { colors } = useTheme();

  return (
    <View
      accessibilityRole="alert"
      style={[styles.box, { backgroundColor: colors.errorSurface }]}>
      <AppText variant="title" color="error" style={styles.center}>
        {title}
      </AppText>
      <AppText variant="body" color="error" style={styles.center}>
        {message}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 24,
    padding: spacing.screen,
    gap: spacing.sm,
    alignItems: 'center',
  },
  center: {
    textAlign: 'center',
  },
});
