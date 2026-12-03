import { Text, type TextProps } from 'react-native';

import { textScaling, typography, useTheme, type TypographyVariant } from '@/theme';

type TextColor = 'text' | 'muted' | 'primary' | 'warning' | 'error' | 'info' | 'onPrimary';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  color?: TextColor;
};

export function AppText({
  variant = 'body',
  color = 'text',
  style,
  maxFontSizeMultiplier = textScaling.maxFontSizeMultiplier,
  ...rest
}: AppTextProps) {
  const { colors } = useTheme();

  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[typography[variant], { color: colors[color] }, style]}
      {...rest}
    />
  );
}
