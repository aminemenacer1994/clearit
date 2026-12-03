import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { protectCards } from '@/advice/deckCards';
import { identifyClauses, protectSummary } from '@/advice/protect';
import { Button, ErrorRecoveryActions, ErrorState, Header, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { AdviceEditor } from '@/features/advice/AdviceEditor';
import { AdviceSwipeDeck } from '@/features/advice/AdviceSwipeDeck';
import { useAdviceDraft } from '@/features/advice/useAdviceDraft';
import { useToolContext } from '@/features/contextual/useToolContext';
import { radius, spacing, useTheme } from '@/theme';

export function ProtectScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);
  const entitlements = readEntitlementFixture('pro');
  const analysis = boot.status === 'ready' ? identifyClauses(boot.context) : null;
  const draft = useAdviceDraft(documentId, 'protect');
  const editedSummary = draft.summaryFor(analysis ? protectSummary(analysis) : '');
  const [notesOpen, setNotesOpen] = useState(false);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const canSave = isFeatureEnabled(entitlements, 'protect');

  if (boot.status === 'loading' || !draft.ready) {
    return (
      <Screen
        header={
          <Header
            title="Protect"
            subtitle="Reading the record…"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <AppText color="muted">Loading record context…</AppText>
      </Screen>
    );
  }

  if (boot.status !== 'ready' || !analysis) {
    return (
      <Screen
        header={
          <Header
            title="Protect"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <ErrorState
          title="Record unavailable"
          message="Open a library record, then try again."
          action={<ErrorRecoveryActions showLibrary />}
        />
      </Screen>
    );
  }

  return (
    <>
      <AdviceSwipeDeck
        title="Protect"
        subtitle={boot.context.title}
        cards={protectCards(analysis)}
        emptyTitle="No significant clauses found"
        emptyMessage="Nothing in this copy matched renewal, cancellation, penalty, data permission, payment, or an unusual condition. That is not a judgement that the document is safe."
        notice={
          <View style={styles.notice}>
            <AppText variant="caption" color="muted">
              {analysis.boundary}
            </AppText>
            {analysis.incompleteContract ? (
              <AppText variant="caption" color="warning">
                This copy looks incomplete. Missing clauses are not filled in.
              </AppText>
            ) : null}
          </View>
        }>
        {analysis.findings.length > 0 ? (
          <View style={[styles.impact, { backgroundColor: colors.sage, borderColor: colors.border }]}>
            <AppText variant="label" color="primary">
              Personal impact
            </AppText>
            {analysis.findings.map((finding) => (
              <AppText key={finding.heading} color="muted">
                {finding.heading}: {finding.personalImpact}
              </AppText>
            ))}
          </View>
        ) : null}
        {analysis.contradictions.length > 0 ? (
          <Button label="Conflicting instructions" variant="secondary" onPress={() => setConflictsOpen(true)} />
        ) : null}
        <Button
          label="Notes and save"
          variant="secondary"
          disabled={!canSave}
          accessibilityHint="Edit the summary and keep it with this document"
          onPress={() => setNotesOpen(true)}
        />
      </AdviceSwipeDeck>
      <Sheet visible={conflictsOpen} title="Conflicting instructions" onClose={() => setConflictsOpen(false)}>
        {analysis.contradictions.map((item) => (
          <AppText key={item}>{item}</AppText>
        ))}
        <Button label="Close" variant="secondary" onPress={() => setConflictsOpen(false)} />
      </Sheet>
      <Sheet visible={notesOpen} title="Notes on this document" onClose={() => setNotesOpen(false)}>
        <AdviceEditor
          summary={editedSummary}
          onSummary={draft.setEditedSummary}
          reasoning={draft.userReasoning}
          onReasoning={draft.setUserReasoning}
        />
        <Button
          label="Save on this document"
          disabled={!canSave}
          onPress={() => {
            void draft.save(`Protect — ${boot.context.title}`, editedSummary);
          }}
        />
        {draft.savedNote ? (
          <AppText variant="caption" color="muted">
            {draft.savedNote}
          </AppText>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  impact: {
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
  notice: {
    gap: spacing.xs,
  },
});
