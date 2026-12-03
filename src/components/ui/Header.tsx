import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { AppText } from '@/components/ui/Text';
import { spacing } from '@/theme';

type HeaderProps = {
  title: string;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
};

export function Header({ title, subtitle, leading, trailing }: HeaderProps) {
  return (
    <View style={styles.row}>
      {leading}
      <View style={styles.titles}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <AppText variant="caption" color="muted">
              {subtitle}
            </AppText>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

export function HeaderBackButton({
  accessibilityLabel = 'Back',
  onPress,
}: {
  accessibilityLabel?: string;
  onPress?: () => void;
}) {
  return (
    <IconButton
      icon={ChevronLeft}
      accessibilityLabel={accessibilityLabel}
      onPress={
        onPress ??
        (() => {
          router.back();
        })
      }
    />
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  titles: {
    flex: 1,
    gap: spacing.xs,
  },
});
