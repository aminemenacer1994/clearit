import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { formCards } from '@/advice/deckCards';
import { applyChecklistMarks, formsSummary, parseFormFields } from '@/advice/forms';
import { Button, ErrorRecoveryActions, ErrorState, Header, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { AdviceEditor } from '@/features/advice/AdviceEditor';
import { AdviceSwipeDeck } from '@/features/advice/AdviceSwipeDeck';
import { useAdviceDraft } from '@/features/advice/useAdviceDraft';
import { useToolContext } from '@/features/contextual/useToolContext';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import { spacing } from '@/theme';

export function FormsScreen() {
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);
  const entitlements = readEntitlementFixture('pro');
  const analysis = boot.status === 'ready' ? parseFormFields(boot.context) : null;
  const draft = useAdviceDraft(documentId, 'forms');
  const editedSummary = draft.summaryFor(analysis ? formsSummary(analysis) : '');
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const canSave = isFeatureEnabled(entitlements, 'forms');

  if (boot.status === 'loading' || !draft.ready) {
    return (
      <Screen
        header={
          <Header
            title="Forms"
            subtitle="Reading fields…"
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
            title="Forms"
            leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
          />
        }>
        <ErrorState
          title="Record unavailable"
          message="Open a library record, then try again."
          action={<ErrorRecoveryActions showLibrary documentId={documentId || null} />}
        />
      </Screen>
    );
  }

  const checklist = applyChecklistMarks(analysis, draft.checklistMarks).checklist;
  const missingCount = checklist.filter((item) => !item.notedPresent).length;

  return (
    <>
      <AdviceSwipeDeck
        title="Forms"
        subtitle={boot.context.title}
        cards={formCards(analysis)}
        emptyTitle="No form fields found"
        emptyMessage="This record did not contain labelled fields. ClearIt will not invent questions or fill a form in."
        notice={
          <View style={styles.notice}>
            <AppText variant="caption" color="muted">
              ClearIt will not complete, sign, or submit this form. Sensitive values are not saved.
            </AppText>
            <AppText variant="caption" color="muted">
              {analysis.boundary}
            </AppText>
          </View>
        }>
        <Button
          label={missingCount > 0 ? `Missing information (${missingCount})` : 'Missing information'}
          variant="secondary"
          onPress={() => setChecklistOpen(true)}
        />
        <Button
          label="Notes and save"
          variant="secondary"
          disabled={!canSave}
          accessibilityHint="Save checklist marks and notes with this document"
          onPress={() => setNotesOpen(true)}
        />
        <StuckAssistTrigger
          context={{
            surface: 'forms',
            documentId: boot.context.documentId,
            textHint: boot.context.text,
          }}
        />
      </AdviceSwipeDeck>
      <Sheet visible={checklistOpen} title="Missing information" onClose={() => setChecklistOpen(false)}>
        <AppText color="muted">
          Marking an item only records that you have it elsewhere. The value stays out of ClearIt.
        </AppText>
        {analysis.contradictions.map((item) => (
          <AppText key={item} variant="caption" color="warning">
            {item}
          </AppText>
        ))}
        {checklist.length === 0 ? <AppText color="muted">No missing fields were detected.</AppText> : null}
        {checklist.map((item) => (
          <View key={item.id} style={styles.item}>
            <AppText>{item.label}</AppText>
            {item.sensitive ? (
              <AppText variant="caption" color="warning">
                Sensitive. ClearIt does not ask you to type it here.
              </AppText>
            ) : null}
            <Button
              label={item.notedPresent ? 'Marked as gathered' : 'Mark as gathered'}
              variant={item.notedPresent ? 'primary' : 'secondary'}
              accessibilityHint="Records that you have this information somewhere else"
              onPress={() => draft.setChecklistMark(item.id, !item.notedPresent)}
            />
          </View>
        ))}
        <Button label="Close" variant="secondary" onPress={() => setChecklistOpen(false)} />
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
            void draft.save(`Forms — ${boot.context.title}`, editedSummary);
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
  notice: {
    gap: spacing.xs,
  },
  item: {
    gap: spacing.xs,
  },
});
