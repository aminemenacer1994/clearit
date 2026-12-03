import { router, useFocusEffect } from 'expo-router';
import { Settings } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Header, IconButton, MainTabs, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { buildDailyClear } from '@/dailyClear/buildDailyClear';
import { buildHomeBrief, type HomeBrief } from '@/features/home/buildHomeBrief';
import { HomeIntentGrid } from '@/features/home/HomeIntentGrid';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import { radius, spacing, useTheme } from '@/theme';

export function HomeScreen() {
  const { colors } = useTheme();
  const [brief, setBrief] = useState<HomeBrief | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      let active: { close: () => Promise<void> } | null = null;
      openKnowledgeEngine()
        .then(async (opened) => {
          if (cancelled) {
            await opened.close();
            return;
          }
          active = opened;
          const records = await opened.knowledge.searchLibrary();
          const pendingChanges = await opened.knowledge.matching().pendingReviews();
          const plan = await buildDailyClear(opened.knowledge, opened.knowledge.records());
          if (cancelled) {
            return;
          }
          setBrief(buildHomeBrief(records, plan, pendingChanges));
        })
        .catch(() => {
          if (!cancelled) {
            setBrief(null);
          }
        });
      return () => {
        cancelled = true;
        void active?.close();
      };
    }, []),
  );

  return (
    <Screen
      header={
        <Header
          title="clearit."
          trailing={
            <IconButton
              icon={Settings}
              accessibilityLabel="Settings"
              accessibilityHint="Privacy, appearance, and the documents stored on this device"
              onPress={() => {
                router.push('/settings');
              }}
            />
          }
        />
      }
      footer={<MainTabs />}>
      <View style={styles.hero}>
        <AppText variant="screenTitle" accessibilityRole="header">
          Let&apos;s make sense of it.
        </AppText>
        <AppText variant="bodyLarge" color="muted">
          Whatever you&apos;re dealing with, start here.
        </AppText>
        <View style={styles.primaryCta}>
          <Button
            label="Understand something"
            accessibilityHint="Add a letter, screenshot, PDF or text"
            onPress={() => {
              router.navigate('/capture');
            }}
          />
          <AppText variant="caption" color="muted">
            Add a letter, screenshot, PDF or text.
          </AppText>
        </View>
        <HomeIntentGrid />
        {brief?.continueId ? (
          <View style={styles.follow}>
            <Button
              label={continueLabel(brief.continueTitle)}
              variant="secondary"
              accessibilityHint="Opens the document you have not finished reading"
              onPress={() => {
                router.push(`/record/${brief.continueId}`);
              }}
            />
            {brief.moreOpen > 0 ? (
              <AppText variant="caption" color="muted">
                {brief.moreOpen === 1
                  ? '1 more is still open in your library.'
                  : `${brief.moreOpen} more are still open in your library.`}
              </AppText>
            ) : null}
          </View>
        ) : null}
        {brief?.changeReview ? (
          <Button
            label={changeLabel(brief.changeReview.title)}
            variant="secondary"
            accessibilityHint="Opens a review of what changed between related documents"
            onPress={() => {
              const { scope, id } = brief.changeReview!;
              router.push(`/changes/${scope}/${id}`);
            }}
          />
        ) : null}
        {brief?.daily ? (
          <View style={[styles.dailyClear, { backgroundColor: colors.sage, borderColor: colors.border }]}>
            <AppText variant="sectionTitle">Daily Clear</AppText>
            {brief.dailyHint ? (
              <AppText variant="caption" color="muted">
                {brief.dailyHint}
              </AppText>
            ) : null}
            <Button
              label="Open Daily Clear"
              variant="secondary"
              accessibilityHint={brief.dailyHint ?? 'Items that still need you today'}
              onPress={() => {
                router.push('/daily-clear');
              }}
            />
          </View>
        ) : null}
        {brief?.showLibrary ? (
          <Button
            label={libraryLabel(brief.savedCount)}
            variant="ghost"
            accessibilityHint="Opens documents saved on this device"
            onPress={() => {
              router.navigate('/library');
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function continueLabel(title: string | undefined): string {
  const name = title?.trim() || 'Untitled';
  return name.length > 42 ? `Continue · ${name.slice(0, 41)}…` : `Continue · ${name}`;
}

function libraryLabel(count: number): string {
  return count === 1 ? 'Your library · 1 saved' : `Your library · ${count} saved`;
}

function changeLabel(title: string): string {
  const name = title.trim() || 'Related documents';
  const short = name.length > 36 ? `${name.slice(0, 35)}…` : name;
  return `Review changes · ${short}`;
}

const styles = StyleSheet.create({
  hero: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
  },
  primaryCta: {
    gap: spacing.sm,
  },
  dailyClear: {
    gap: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
  follow: {
    gap: spacing.sm,
  },
});