import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';

import {
  axisLabel,
  buildDecisionComparison,
  decisionSummary,
  defaultPriorities,
} from '@/advice/decision';
import { DECISION_AXES, type DecisionComparison } from '@/advice/types';
import { Button, Card, EmptyState, ErrorRecoveryActions, ErrorState, Header, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { DocumentContext, GroundedEvidence } from '@/contextual/types';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { AdviceEditor } from '@/features/advice/AdviceEditor';
import { ComparisonTable } from '@/features/advice/ComparisonTable';
import { useAdviceDraft } from '@/features/advice/useAdviceDraft';
import { EvidencePanel } from '@/features/contextual/EvidencePanel';
import { useToolContext } from '@/features/contextual/useToolContext';

export function DecisionScreen() {
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="Decision"
            subtitle="Comparing confirmed facts…"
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
            title="Decision"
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

  return <DecisionReady context={boot.context} />;
}

function DecisionReady({ context }: { context: DocumentContext }) {
  const entitlements = readEntitlementFixture('pro');
  const draft = useAdviceDraft(context.documentId, 'decision');
  const priorities = draft.priorities ?? defaultPriorities();
  const comparison = useMemo(
    () => buildDecisionComparison(context, priorities),
    [context, priorities],
  );
  const editedSummary = draft.summaryFor(decisionSummary(comparison));
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const canSave = isFeatureEnabled(entitlements, 'decision');

  if (!draft.ready) {
    return (
      <Screen
        header={
          <Header
            title="Decision"
            subtitle={context.title}
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <AppText color="muted">Opening any notes saved on this document…</AppText>
      </Screen>
    );
  }

  const evidence = evidenceFor(comparison);

  return (
    <Screen
      scroll
      header={
        <Header
          title="Decision"
          subtitle={context.title}
          leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
        />
      }>
      <AppText color="muted">{comparison.boundary}</AppText>
      <AppText variant="caption" color="muted">
        Priorities change which differences are explained. They do not create a score, and ClearIt does not select an
        option.
      </AppText>
      {comparison.options.length === 0 ? (
        <EmptyState
          title="No comparable options"
          message="This record does not list options with cost, commitment, convenience, and constraints. ClearIt will not invent options or scores."
        />
      ) : (
        <>
          {DECISION_AXES.map((axis) => (
            <Button
              key={axis}
              label={priorities[axis] ? `${axisLabel(axis)} · on` : `${axisLabel(axis)} · off`}
              variant={priorities[axis] ? 'primary' : 'secondary'}
              accessibilityHint={
                priorities[axis]
                  ? 'Included in the trade-off explanation'
                  : 'Left out of the trade-off explanation'
              }
              onPress={() => {
                draft.setPriorities({ ...priorities, [axis]: !priorities[axis] });
              }}
            />
          ))}
          {comparison.equalAlternatives ? (
            <AppText>Confirmed points match. No option is selected.</AppText>
          ) : (
            <AppText color="muted">Trade-offs are for you to weigh. No option is selected.</AppText>
          )}
          <Card title="Comparison">
            <ComparisonTable options={comparison.options} />
          </Card>
          <Card title="Trade-offs">
            {comparison.tradeoffs.map((item) => (
              <AppText key={item.id}>{item.text}</AppText>
            ))}
          </Card>
          {comparison.unknowns.length > 0 ? (
            <Card title="Unknown">
              {comparison.unknowns.map((item) => (
                <AppText key={item} color="warning">
                  {item}
                </AppText>
              ))}
            </Card>
          ) : null}
          <Card title="Assumptions">
            {comparison.assumptions.map((item) => (
              <AppText key={item} color="muted">
                {item}
              </AppText>
            ))}
          </Card>
          <Button label="Show source excerpts" variant="secondary" onPress={() => setEvidenceOpen(true)} />
        </>
      )}
      <Card title="Your decision summary">
        <AdviceEditor
          summary={editedSummary}
          onSummary={draft.setEditedSummary}
          reasoning={draft.userReasoning}
          onReasoning={draft.setUserReasoning}
          summaryLabel="Editable summary"
        />
        <Button
          label="Replace summary with current trade-offs"
          variant="ghost"
          onPress={() => draft.replaceSummary(decisionSummary(comparison))}
        />
        <Button
          label="Save on this document"
          disabled={!canSave}
          accessibilityHint="Keeps your summary, reasoning, and priorities with this record"
          onPress={() => {
            void draft.save(`Decision — ${context.title}`, editedSummary);
          }}
        />
        {draft.savedNote ? (
          <AppText variant="caption" color="muted">
            {draft.savedNote}
          </AppText>
        ) : null}
      </Card>
      <Sheet visible={evidenceOpen} title="Evidence" onClose={() => setEvidenceOpen(false)}>
        <EvidencePanel items={evidence} emptyLabel="No option lines to quote." />
        <Button label="Close" variant="secondary" onPress={() => setEvidenceOpen(false)} />
      </Sheet>
    </Screen>
  );
}

function evidenceFor(comparison: DecisionComparison): GroundedEvidence[] {
  const items: GroundedEvidence[] = [];
  for (const option of comparison.options) {
    for (const cell of option.cells) {
      if (!cell.excerpt) {
        continue;
      }
      items.push({
        id: `${option.id}-${cell.axis}`,
        label: `${option.label} · ${axisLabel(cell.axis)}`,
        excerpt: cell.excerpt,
        uncertain: !cell.known,
      });
    }
  }
  return items;
}
