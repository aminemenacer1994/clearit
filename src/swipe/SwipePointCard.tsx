import { StyleSheet, View } from 'react-native';
import { GestureDetector, ScrollView, type GestureType } from 'react-native-gesture-handler';

import { AppText } from '@/components/ui/Text';
import { isSimplestExplanation } from '@/swipe/deckSelectors';
import type { DeckCard, ExplanationLevel } from '@/swipe/types';
import { deckCardBackground, deckCardSurfaceKind } from '@/theme/cardSurface';
import { elevation, radius, spacing, textScaling, useTheme } from '@/theme';

type ScrollMetrics = {
  offset?: number;
  content?: number;
  layout?: number;
};

type SwipePointCardProps = {
  card: DeckCard;
  explanation: string;
  level: ExplanationLevel;
  showDetails: boolean;
  bookmarked: boolean;
  scrollGesture: GestureType;
  onScrollMetrics: (metrics: ScrollMetrics) => void;
};

export function SwipePointCard({
  card,
  explanation,
  level,
  showDetails,
  bookmarked,
  scrollGesture,
  onScrollMetrics,
}: SwipePointCardProps) {
  const { colors } = useTheme();
  const simplest = isSimplestExplanation(level);
  const surfaceKind = deckCardSurfaceKind(card);
  const cardBackground = deckCardBackground(surfaceKind, colors);
  const significant = surfaceKind === 'warning';
  const label = `${card.heading}. ${card.category}. ${explanation}${simplest ? ' Simplest wording.' : ''}`;

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={label}
      style={[styles.card, elevation.card, { backgroundColor: cardBackground, borderColor: colors.border }]}>
      <View style={styles.metaRow}>
        <AppText variant="caption" color="muted">
          {card.category}
        </AppText>
        {bookmarked ? (
          <AppText variant="caption" color="primary" accessibilityLabel="Bookmarked">
            Saved
          </AppText>
        ) : null}
      </View>
      <AppText variant="cardTitle" maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}>
        {card.heading}
      </AppText>
      {simplest ? (
        <AppText variant="caption" color="primary" accessibilityLiveRegion="polite">
          Simplest wording
        </AppText>
      ) : null}
      <GestureDetector gesture={scrollGesture}>
        <ScrollView
          style={styles.scroll}
          nestedScrollEnabled
          directionalLockEnabled
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          accessibilityRole="text"
          onLayout={(event) => {
            onScrollMetrics({ layout: event.nativeEvent.layout.height });
          }}
          onContentSizeChange={(_width, height) => {
            onScrollMetrics({ content: height });
          }}
          onScroll={(event) => {
            onScrollMetrics({ offset: event.nativeEvent.contentOffset.y });
          }}>
          <AppText maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}>{explanation}</AppText>
        </ScrollView>
      </GestureDetector>
      {card.warnings.length > 0 && !significant ? (
        <View
          style={[
            styles.warningBox,
            {
              backgroundColor: surfaceKind === 'deadline' ? colors.warningSurface : colors.errorSurface,
            },
          ]}>
          {card.warnings.map((warning) => (
            <AppText
              key={warning}
              variant="caption"
              style={[
                styles.warningText,
                { color: surfaceKind === 'deadline' ? colors.warning : colors.error },
              ]}
              maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}>
              {warning}
            </AppText>
          ))}
        </View>
      ) : null}
      {card.warnings.length > 0 && significant ? (
        <View style={styles.warningInset}>
          {card.warnings.map((warning) => (
            <AppText
              key={warning}
              variant="caption"
              color="error"
              maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}>
              {warning}
            </AppText>
          ))}
        </View>
      ) : null}
      {showDetails ? (
        <View style={[styles.details, { borderTopColor: colors.border }]}>
          <AppText variant="label">Details</AppText>
          {card.facts.map((fact) => (
            <AppText key={fact} variant="body" color="muted">
              • {fact}
            </AppText>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.screen,
    gap: spacing.md,
    minHeight: 280,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  scroll: {
    flex: 1,
  },
  warningBox: {
    borderRadius: radius.button,
    padding: spacing.md,
    gap: spacing.xs,
  },
  warningText: {},
  warningInset: {
    gap: spacing.xs,
  },
  details: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
