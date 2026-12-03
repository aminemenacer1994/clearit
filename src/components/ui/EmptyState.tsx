import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { elevation, radius, spacing, useTheme } from '@/theme';

type EmptyStateProps = {
  title: string;
  message: string;
  icon?: ReactNode;
  action?: ReactNode;
};

export function EmptyState({ title, message, icon, action }: EmptyStateProps) {
  const { colors } = useTheme();

  return (
    <View
      accessibilityRole="summary"
      style={[styles.box, elevation.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {icon}
      <AppText variant="title" style={styles.center}>
        {title}
      </AppText>
      <AppText variant="body" color="muted" style={styles.center}>
        {message}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.screen,
    gap: spacing.md,
    alignItems: 'center',
  },
  center: {
    textAlign: 'center',
  },
});
