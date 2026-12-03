import { router } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { Compass, DoorOpen, Scale, Zap } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { USER_INTENTIONS } from '@/intent/catalog';
import { writeSessionIntention } from '@/intent/persistence';
import type { UserIntentionId } from '@/intent/types';
import { radius, spacing, useTheme } from '@/theme';

const ICONS: Record<UserIntentionId, LucideIcon> = {
  exit: DoorOpen,
  worth: Scale,
  unstuck: Zap,
  next: Compass,
};

export function HomeIntentGrid() {
  const { colors } = useTheme();

  return (
    <View style={styles.grid} accessibilityRole="list">
      {USER_INTENTIONS.map((intent) => {
        const Icon = ICONS[intent.id];
        return (
          <Pressable
            key={intent.id}
            accessibilityRole="button"
            accessibilityLabel={`${intent.question} ${intent.homeSubtitle}`}
            accessibilityHint="Opens capture with this intention remembered for your review"
            onPress={() => {
              void writeSessionIntention(intent.id).then(() => {
                router.navigate({ pathname: '/capture', params: { intent: intent.id } });
              });
            }}
            style={({ pressed }) => [
              styles.cell,
              {
                backgroundColor: colors.sage,
                borderColor: colors.border,
              },
              pressed ? styles.pressed : null,
            ]}>
            <View style={[styles.iconWrap, { backgroundColor: colors.neutralSurface }]}>
              <Icon color={colors.primary} size={18} strokeWidth={2} accessibilityElementsHidden />
            </View>
            <View style={styles.copy}>
              <AppText variant="cardTitle">{intent.question}</AppText>
              <AppText variant="caption" color="muted">
                {intent.homeSubtitle}
              </AppText>
            </View>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Describe a situation"
        accessibilityHint="Type what is going on without a document yet"
        onPress={() => {
          router.navigate({ pathname: '/capture', params: { situation: '1' } });
        }}
        style={({ pressed }) => [
          styles.cell,
          styles.situation,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          pressed ? styles.pressed : null,
        ]}>
        <View style={styles.copy}>
          <AppText variant="cardTitle">Describe a situation</AppText>
          <AppText variant="caption" color="muted">
            No document yet — start with words.
          </AppText>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cell: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '46%',
    minHeight: spacing.touchTarget + spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.md,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.9,
  },
  situation: {
    width: '100%',
    flexBasis: '100%',
  },
});