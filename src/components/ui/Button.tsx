import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { radius, spacing, useTheme } from '@/theme';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  compact?: boolean;
  accessibilityHint?: string;
  accessibilityState?: { disabled?: boolean; selected?: boolean };
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  compact = false,
  accessibilityHint,
  accessibilityState,
}: ButtonProps) {
  const { colors } = useTheme();

  const backgroundColor =
    variant === 'primary' ? colors.primary : variant === 'secondary' ? colors.frostedGreen : 'transparent';
  const labelColor = variant === 'primary' ? 'onPrimary' : variant === 'ghost' ? 'primary' : 'text';
  const borderColor = variant === 'ghost' ? colors.border : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [
        styles.base,
        {
          backgroundColor,
          borderColor,
        },
        compact ? styles.compact : null,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}>
      <AppText variant="label" color={labelColor}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'stretch',
    minHeight: spacing.touchTarget,
    borderRadius: radius.button,
    borderWidth: 1,
    paddingHorizontal: spacing.screen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    alignSelf: 'auto',
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: '30%',
    paddingHorizontal: spacing.sm,
  },
  pressed: {
    opacity: 0.88,
  },
  disabled: {
    opacity: 0.4,
  },
});
