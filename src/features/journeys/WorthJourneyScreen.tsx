import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { defaultPriorities } from '@/advice/decision';
import { DECISION_AXES, type PrioritySelection } from '@/advice/types';
import { buildWorthAssessment, worthAssessmentSummary } from '@/journeys/worth';
import { Button, Card, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { AdviceEditor } from '@/features/advice/AdviceEditor';
import { useAdviceDraft } from '@/features/advice/useAdviceDraft';
import { useToolContext } from '@/features/contextual/useToolContext';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import { IntentionActionPanel } from '@/features/intent/IntentionActionPanel';
import { inferSuggestedIntentions } from '@/intent/infer';
import { resolveIntentActions } from '@/intent/resolve';
import { spacing } from '@/theme';

export function WorthJourneyScreen() {
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="Worth the effort"
            subtitle="Weighing what is known…"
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
            title="Worth the effort"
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

  return <WorthJourneyReady context={boot.context} />;
}

function WorthJourneyReady({ context }: { context: Parameters<typeof buildWorthAssessment>[0] }) {
  const draft = useAdviceDraft(context.documentId, 'worth');
  const entitlements = readEntitlementFixture('pro');
  const canSave = isFeatureEnabled(entitlements, 'decision');
  const [notesOpen, setNotesOpen] = useState(false);
  const priorities = draft.priorities ?? defaultPriorities();
  const assessment = useMemo(() => buildWorthAssessment(context, priorities), [context, priorities]);
  const editedSummary = draft.summaryFor(worthAssessmentSummary(assessment));

  const related = resolveIntentActions({
    userIntention: 'worth',
    suggestedIntentions: inferSuggestedIntentions({ text: context.text }),
    cards: [],
    extraText: context.text,
  });

  if (!draft.ready) {
    return (
      <Screen
        header={
          <Header
            title="Worth the effort"
            subtitle={context.title}
            leading={<HeaderBackButton accessibilityLabel="Back" />}
          />
        }>
        <AppText color="muted">Loading saved notes…</AppText>
      </Screen>
    );
  }

  return (
    <>
      <Screen
        scroll
        header={
          <Header
            title="Worth the effort"
            subtitle={context.title}
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <Card title="Assessment">
          <AppText variant="label" color="primary">
            {assessment.verdictTitle}
          </AppText>
          <AppText color="muted">{assessment.verdictSummary}</AppText>
        </Card>

        {assessment.financialBenefit ? (
          <Card title="Potential financial benefit">
            <AppText>{assessment.financialBenefit}</AppText>
          </Card>
        ) : null}

        <Card title="Time and effort">
          <AppText color="muted">{assessment.effortEstimate}</AppText>
        </Card>

        <View style={styles.section}>
          <AppText variant="sectionTitle">Your priorities</AppText>
          <AppText variant="caption" color="muted">
            Used to frame the comparison. ClearIt does not score options.
          </AppText>
          <View style={styles.priorityRow}>
            {DECISION_AXES.map((axis) => (
              <Button
                key={axis}
                label={axisLabel(axis)}
                variant={priorities[axis] ? 'primary' : 'ghost'}
                onPress={() => {
                  draft.setPriorities(togglePriority(priorities, axis));
                }}
              />
            ))}
          </View>
        </View>

        <Card title="Costs of taking action">
          {assessment.actionCosts.map((line) => (
            <AppText key={line} color="muted">
              {line}
            </AppText>
          ))}
        </Card>

        <Card title="Uncertainty">
          {assessment.uncertaintyNotes.map((line) => (
            <AppText key={line} color="muted">
              {line}
            </AppText>
          ))}
        </Card>

        {assessment.alternatives.length > 0 ? (
          <Card title="Alternatives">
            {assessment.alternatives.map((line) => (
              <AppText key={line} color="muted">
                {line}
              </AppText>
            ))}
          </Card>
        ) : null}

        <Card title="Next actions">
          {assessment.nextActions.map((line) => (
            <AppText key={line} color="muted">
              {line}
            </AppText>
          ))}
        </Card>

        <IntentionActionPanel
          documentId={context.documentId}
          userIntention="worth"
          forUser={related.forUser}
          suggested={related.suggested}
          extraText={context.text}
          phase="complete"
          showJourneyOverview={false}
        />

        <StuckAssistTrigger
          context={{
            surface: 'journey-summary',
            documentId: context.documentId,
            textHint: context.text,
          }}
        />

        <AppText variant="caption" color="muted">
          {assessment.boundary}
        </AppText>

        <Button label="Notes and save" variant="secondary" disabled={!canSave} onPress={() => setNotesOpen(true)} />
        {draft.savedNote ? <AppText color="muted">{draft.savedNote}</AppText> : null}
      </Screen>

      <Sheet visible={notesOpen} title="Effort assessment — notes" onClose={() => setNotesOpen(false)}>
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
            void draft.save(`Worth — ${context.title}`, editedSummary);
            setNotesOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

function axisLabel(axis: (typeof DECISION_AXES)[number]): string {
  const labels: Record<(typeof DECISION_AXES)[number], string> = {
    cost: 'Cost',
    commitment: 'Commitment',
    convenience: 'Convenience',
    constraints: 'Constraints',
  };
  return labels[axis];
}

function togglePriority(current: PrioritySelection, axis: (typeof DECISION_AXES)[number]): PrioritySelection {
  return { ...current, [axis]: !current[axis] };
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  priorityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});