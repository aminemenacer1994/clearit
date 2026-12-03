import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { elevation, radius, spacing, useTheme } from '@/theme';

type CardTone = 'surface' | 'sage' | 'frosted';
type CardTitleVariant = 'sectionTitle' | 'title' | 'cardTitle';

type CardProps = {
  children: ReactNode;
  title?: string;
  titleVariant?: CardTitleVariant;
  tone?: CardTone;
  elevated?: boolean;
};

export function Card({
  children,
  title,
  titleVariant = 'sectionTitle',
  tone = 'surface',
  elevated = true,
}: CardProps) {
  const { colors } = useTheme();

  const backgroundColor =
    tone === 'sage' ? colors.sage : tone === 'frosted' ? colors.frostedGreen : colors.surface;

  return (
    <View
      style={[
        styles.card,
        elevated ? elevation.card : null,
        {
          backgroundColor,
          borderColor: colors.border,
        },
      ]}>
      {title ? <AppText variant={titleVariant}>{title}</AppText> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.screen,
    gap: spacing.md,
  },
});