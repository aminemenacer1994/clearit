import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { spacing, useTheme } from '@/theme';

type ListItemProps = {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  accessibilityHint?: string;
};

export function ListItem({
  title,
  subtitle,
  onPress,
  leading,
  trailing,
  accessibilityHint,
}: ListItemProps) {
  const { colors } = useTheme();
  const interactive = typeof onPress === 'function';

  return (
    <Pressable
      accessibilityRole={interactive ? 'button' : 'text'}
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      disabled={!interactive}
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border },
        pressed && interactive ? styles.pressed : null,
      ]}>
      {leading}
      <View style={styles.copy}>
        <AppText variant="body">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  copy: {
    flex: 1,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.88,
  },
});
