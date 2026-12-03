import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, ErrorRecoveryActions, ErrorState, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { ImStuckSheet } from '@/features/stuck/ImStuckSheet';
import { IntentionActionPanel } from '@/features/intent/IntentionActionPanel';
import { useToolContext } from '@/features/contextual/useToolContext';
import { inferSuggestedIntentions } from '@/intent/infer';
import { resolveIntentActions } from '@/intent/resolve';
import { UNSTUCK_BOUNDARY, UNSTUCK_INTRO } from '@/journeys/unstuck';
import { STUCK_BARRIER_SPECS } from '@/stuck/barriers';
import type { StuckBarrierId, StuckContext } from '@/stuck/types';
import { spacing } from '@/theme';

function UnstuckJourneyHome() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [barrier, setBarrier] = useState<StuckBarrierId | null>(null);
  const context: StuckContext = { surface: 'home' };
  const related = useMemo(
    () =>
      resolveIntentActions({
        userIntention: 'unstuck',
        suggestedIntentions: [],
        cards: [],
      }),
    [],
  );

  return (
    <>
      <Screen
        scroll
        header={
          <Header
            title="I'm stuck"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <Card title="What blocks you?">
          <AppText color="muted">{UNSTUCK_INTRO}</AppText>
          <AppText variant="caption" color="muted">
            {UNSTUCK_BOUNDARY}
          </AppText>
        </Card>
        <View style={styles.block}>
          {STUCK_BARRIER_SPECS.map((spec) => (
            <Button
              key={spec.id}
              label={spec.label}
              variant="secondary"
              accessibilityHint={spec.shortHint}
              onPress={() => {
                setBarrier(spec.id);
                setSheetOpen(true);
              }}
            />
          ))}
        </View>
        <View style={styles.block}>
          <Button
            label="Add a document"
            accessibilityHint="Capture a letter, email, or form"
            onPress={() => {
              router.push({ pathname: '/capture', params: { intent: 'unstuck' } });
            }}
          />
          <Button
            label="Open library"
            variant="secondary"
            onPress={() => {
              router.push('/library');
            }}
          />
        </View>
        {related.forUser.length > 0 ? (
          <IntentionActionPanel
            documentId={null}
            userIntention="unstuck"
            forUser={related.forUser}
            suggested={related.suggested}
            showJourneyOverview={false}
          />
        ) : null}
      </Screen>
      <ImStuckSheet
        visible={sheetOpen}
        initialBarrier={barrier}
        onClose={() => {
          setSheetOpen(false);
          setBarrier(null);
        }}
        context={context}
      />
    </>
  );
}

function UnstuckJourneyDocument({ documentId }: { documentId: string }) {
  const boot = useToolContext(documentId, undefined);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [barrier, setBarrier] = useState<StuckBarrierId | null>(null);

  const context: StuckContext = useMemo(() => {
    if (boot.status === 'ready') {
      return {
        surface: 'journey-summary',
        documentId: boot.context.documentId,
        textHint: boot.context.text,
      };
    }
    return { surface: 'home', documentId };
  }, [boot, documentId]);

  const related = useMemo(() => {
    if (boot.status !== 'ready') {
      return resolveIntentActions({
        userIntention: 'unstuck',
        suggestedIntentions: [],
        cards: [],
      });
    }
    return resolveIntentActions({
      userIntention: 'unstuck',
      suggestedIntentions: inferSuggestedIntentions({ text: boot.context.text }),
      cards: [],
      extraText: boot.context.text,
    });
  }, [boot]);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="I'm stuck"
            subtitle="Reading the record…"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <AppText color="muted">Loading record context…</AppText>
      </Screen>
    );
  }

  if (boot.status !== 'ready') {
    return (
      <Screen
        header={
          <Header
            title="I'm stuck"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <ErrorState
          title="Record unavailable"
          message="Open a library record, then try again."
          action={<ErrorRecoveryActions showLibrary documentId={documentId} />}
        />
      </Screen>
    );
  }

  return (
    <>
      <Screen
        scroll
        header={
          <Header
            title="I'm stuck"
            subtitle={boot.context.title}
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <Card title="What blocks you?">
          <AppText color="muted">{UNSTUCK_INTRO}</AppText>
          <AppText variant="caption" color="muted">
            {UNSTUCK_BOUNDARY}
          </AppText>
        </Card>
        <View style={styles.block}>
          {STUCK_BARRIER_SPECS.map((spec) => (
            <Button
              key={spec.id}
              label={spec.label}
              variant="secondary"
              accessibilityHint={spec.shortHint}
              onPress={() => {
                setBarrier(spec.id);
                setSheetOpen(true);
              }}
            />
          ))}
        </View>
        <IntentionActionPanel
          documentId={boot.context.documentId}
          userIntention="unstuck"
          forUser={related.forUser}
          suggested={related.suggested}
          extraText={boot.context.text}
          showJourneyOverview={false}
        />
      </Screen>
      <ImStuckSheet
        visible={sheetOpen}
        initialBarrier={barrier}
        onClose={() => {
          setSheetOpen(false);
          setBarrier(null);
        }}
        context={context}
      />
    </>
  );
}

export function UnstuckJourneyScreen() {
  const params = useLocalSearchParams<{ documentId?: string }>();
  const documentId = params.documentId?.trim() || '';
  if (documentId) {
    return <UnstuckJourneyDocument documentId={documentId} />;
  }
  return <UnstuckJourneyHome />;
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.sm,
  },
});