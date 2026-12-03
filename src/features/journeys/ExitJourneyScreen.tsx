import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { buildExitAssessment, exitAssessmentSummary } from '@/journeys/exit';
import { Button, Card, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { AdviceEditor } from '@/features/advice/AdviceEditor';
import { useAdviceDraft } from '@/features/advice/useAdviceDraft';
import { EvidencePanel } from '@/features/contextual/EvidencePanel';
import { useToolContext } from '@/features/contextual/useToolContext';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import { IntentionActionPanel } from '@/features/intent/IntentionActionPanel';
import { inferSuggestedIntentions } from '@/intent/infer';
import { resolveIntentActions } from '@/intent/resolve';
import { spacing } from '@/theme';

export function ExitJourneyScreen() {
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="Can I get out?"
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
            title="Can I get out?"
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

  return <ExitJourneyReady context={boot.context} />;
}

function ExitJourneyReady({ context }: { context: Parameters<typeof buildExitAssessment>[0] }) {
  const assessment = useMemo(() => buildExitAssessment(context), [context]);
  const draft = useAdviceDraft(context.documentId, 'exit');
  const editedSummary = draft.summaryFor(exitAssessmentSummary(assessment));
  const entitlements = readEntitlementFixture('pro');
  const canSave = isFeatureEnabled(entitlements, 'protect');
  const [notesOpen, setNotesOpen] = useState(false);
  const [evidenceSection, setEvidenceSection] = useState<string | null>(null);

  const related = resolveIntentActions({
    userIntention: 'exit',
    suggestedIntentions: inferSuggestedIntentions({ text: context.text }),
    cards: [],
    extraText: context.text,
  });

  const statusCopy =
    assessment.exitRouteStatus === 'documented'
      ? 'A cancellation or notice route is written in this copy.'
      : assessment.exitRouteStatus === 'unclear'
        ? 'Cancellation is mentioned but the copy is incomplete or contradictory.'
        : 'No cancellation route was found in this copy.';

  if (!draft.ready) {
    return (
      <Screen
        header={
          <Header
            title="Can I get out?"
            subtitle={context.title}
            leading={<HeaderBackButton accessibilityLabel="Back" />}
          />
        }>
        <AppText color="muted">Loading saved notes…</AppText>
      </Screen>
    );
  }

  const openEvidence = assessment.sections.find((section) => section.id === evidenceSection);

  return (
    <>
      <Screen
        scroll
        header={
          <Header
            title="Can I get out?"
            subtitle={context.title}
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <Card title="Summary">
          <AppText variant="label" color="primary">
            {statusCopy}
          </AppText>
          <AppText color="muted">{assessment.commitmentSummary}</AppText>
          <AppText variant="caption" color="warning">
            {assessment.disclaimer}
          </AppText>
          <AppText variant="caption" color="muted">
            {assessment.contractualNote}
          </AppText>
        </Card>

        {assessment.contradictions.length > 0 ? (
          <Card title="Conflicting instructions">
            {assessment.contradictions.map((item) => (
              <AppText key={item} color="warning">
                {item}
              </AppText>
            ))}
          </Card>
        ) : null}

        <View style={styles.section}>
          <AppText variant="sectionTitle">What the text says</AppText>
          {assessment.sections.map((section) => (
            <View key={section.id} style={styles.block}>
              <AppText variant="label">{section.title}</AppText>
              <AppText color="muted">{section.body}</AppText>
              {section.evidence.length > 0 ? (
                <Button
                  label="See evidence"
                  variant="ghost"
                  onPress={() => setEvidenceSection(section.id)}
                />
              ) : null}
            </View>
          ))}
        </View>

        <IntentionActionPanel
          documentId={context.documentId}
          userIntention="exit"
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

        <Button
          label="Notes and save"
          variant="secondary"
          disabled={!canSave}
          onPress={() => setNotesOpen(true)}
        />
        {draft.savedNote ? <AppText color="muted">{draft.savedNote}</AppText> : null}
      </Screen>

      <Sheet
        visible={!!openEvidence}
        title={openEvidence?.title ?? 'Evidence'}
        onClose={() => setEvidenceSection(null)}>
        {openEvidence ? <EvidencePanel items={openEvidence.evidence} /> : null}
        <Button label="Close" variant="secondary" onPress={() => setEvidenceSection(null)} />
      </Sheet>

      <Sheet visible={notesOpen} title="Exit options — notes" onClose={() => setNotesOpen(false)}>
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
            void draft.save(`Exit — ${context.title}`, editedSummary);
            setNotesOpen(false);
          }}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  block: {
    gap: spacing.xs,
  },
});