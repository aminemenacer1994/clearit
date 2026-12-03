import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { iconMetrics, spacing, useTheme } from '@/theme';

type IconButtonProps = {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
};

export function IconButton({
  icon: Icon,
  accessibilityLabel,
  onPress,
  disabled = false,
  accessibilityHint,
}: IconButtonProps) {
  const { colors, direction } = useTheme();
  const flip = direction === 'rtl' && /back/i.test(accessibilityLabel);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={spacing.xs}
      android_ripple={{ color: colors.border, borderless: true }}
      style={({ pressed }) => [
        styles.button,
        pressed && !disabled ? { backgroundColor: colors.sage } : null,
        disabled ? styles.disabled : null,
      ]}>
      {({ pressed }) => (
        <Icon
          color={colors.text}
          size={iconMetrics.size}
          strokeWidth={iconMetrics.strokeWidth}
          style={flip ? styles.flip : undefined}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: spacing.touchTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.4,
  },
  flip: {
    transform: [{ scaleX: -1 }],
  },
});
