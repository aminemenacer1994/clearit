import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, TextInput, View } from 'react-native';

import { Button, Card, EmptyState, ErrorRecoveryActions, ErrorState, Header, IconButton, ListItem, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { LibraryRecord, PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { LedgerHistoryView } from '@/features/records/LedgerHistoryView';
import { useRecords } from '@/features/records/useRecords';
import { formatDay, parseDay } from '@/records/dates';
import type { LocalRecords } from '@/records/store';
import {
  OUTCOME_KINDS,
  outcomeKindLabel,
  type CaseStatus,
  type CaseView,
  type OutcomeKind,
} from '@/records/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';

const statuses: CaseStatus[] = ['open', 'waiting', 'resolved', 'archived'];

export function CaseScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const boot = useRecords();
  const id = params.id ?? '';
  if (boot.status === 'loading') {
    return (
      <Screen header={<CaseHeader title="Case" />}>
        <AppText color="muted">Opening this case…</AppText>
      </Screen>
    );
  }
  if (boot.status === 'error') {
    return (
      <Screen header={<CaseHeader title="Case" />}>
        <ErrorState
          title="Case is unavailable"
          message="Local records could not be opened."
          action={<ErrorRecoveryActions showHome showBack />}
        />
      </Screen>
    );
  }
  return <CaseReady id={id} knowledge={boot.knowledge} records={boot.records} />;
}

function CaseHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Header
      title={title}
      subtitle={subtitle}
      leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
    />
  );
}

function CaseReady({
  id,
  knowledge,
  records,
}: {
  id: string;
  knowledge: PersonalKnowledge;
  records: LocalRecords;
}) {
  const [view, setView] = useState<CaseView | null>(null);
  const [library, setLibrary] = useState<LibraryRecord[]>([]);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [kind, setKind] = useState<OutcomeKind>('potential-reduction');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [partial, setPartial] = useState(false);
  const [originalAmount, setOriginalAmount] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [periods, setPeriods] = useState('');
  const [periodUnit, setPeriodUnit] = useState('month');
  const [baselineLabel, setBaselineLabel] = useState('');
  const [baselineStart, setBaselineStart] = useState('');
  const [baselineEnd, setBaselineEnd] = useState('');
  const [comparisonLabel, setComparisonLabel] = useState('');
  const [comparisonStart, setComparisonStart] = useState('');
  const [comparisonEnd, setComparisonEnd] = useState('');
  const [evidence, setEvidence] = useState('');
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [reminderNote, setReminderNote] = useState('');
  const [reminderDue, setReminderDue] = useState('');
  const [reminderDocumentId, setReminderDocumentId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const next = await records.loadCase(id);
    if (!next) {
      setMissing(true);
      return;
    }
    setView(next);
    setLibrary(await knowledge.searchLibrary());
  }, [id, knowledge, records]);

  useEffect(() => {
    let cancelled = false;
    records
      .loadCase(id)
      .then(async (next) => {
        if (cancelled) {
          return;
        }
        if (!next) {
          setMissing(true);
          return;
        }
        setView(next);
        setLibrary(await knowledge.searchLibrary());
      })
      .catch(() => {
        if (!cancelled) {
          setError('This case could not be loaded.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, knowledge, records]);

  const run = async (work: () => Promise<void>) => {
    setError('');
    try {
      await work();
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That change was not saved.');
    }
  };

  if (missing || !view) {
    return (
      <Screen header={<CaseHeader title="Case" />}>
        {error ? <AppText color="error">{error}</AppText> : <AppText color="muted">Opening this case…</AppText>}
        {missing ? (
          <ErrorState
            title="Case not found"
            message="It may have been deleted on this device."
            action={
              <>
                <Button label="Open cases" variant="secondary" onPress={() => router.push('/cases')} />
                <ErrorRecoveryActions showHome showBack={false} />
              </>
            }
          />
        ) : null}
      </Screen>
    );
  }

  const linkedIds = new Set(view.overview.records.map((record) => record.documentId));
  const monetary = kind !== 'resolved-issue' && kind !== 'completed-action';
  const status = view.overview.status;

  return (
    <Screen scroll header={<CaseHeader title={view.overview.title} subtitle={status} />}>
      {error ? <AppText color="error">{error}</AppText> : null}
      <Card title="Status">
        {statuses.map((item) => (
          <Button
            key={item}
            label={item === 'open' && (status === 'resolved' || status === 'archived') ? 'Reopen' : item}
            variant={status === item ? 'primary' : 'secondary'}
            onPress={() => {
              void run(() => records.setCaseStatus(id, item));
            }}
          />
        ))}
      </Card>
      <Card title="Connected records">
        {view.overview.records.length === 0 ? (
          <AppText color="muted">Link records yourself. Nothing is attached on its own.</AppText>
        ) : null}
        {view.overview.records.map((record) => (
          <View key={record.documentId} style={styles.block}>
            <AppText variant="label">{record.title}</AppText>
            {record.alsoLinked.length === 0 ? (
              <AppText variant="caption" color="muted">
                No further confirmed links.
              </AppText>
            ) : (
              record.alsoLinked.map((link) => (
                <AppText key={link.documentId} variant="caption" color="muted">
                  {link.via}: {link.title}
                </AppText>
              ))
            )}
            <Button
              label="Unlink"
              variant="ghost"
              onPress={() => {
                void run(() => records.unlinkDocument(id, record.documentId));
              }}
            />
          </View>
        ))}
        {library.filter((record) => !linkedIds.has(record.documentId)).map((record) => (
          <ListItem
            key={record.documentId}
            title={record.title}
            subtitle="Link to this case"
            onPress={() => {
              void run(() => records.linkDocument(id, record.documentId));
            }}
          />
        ))}
      </Card>
      <Card title="Timeline">
        {view.timeline.length === 0 ? (
          <EmptyState title="No events yet" message="Linked records, drafts, reminders, and outcomes appear here in time order." />
        ) : (
          view.timeline.map((item) => (
            <View key={item.id} style={styles.block}>
              <AppText variant="label">
                {item.kind} · {formatDay(item.occurredAt)}
              </AppText>
              <AppText>{item.title}</AppText>
              {item.detail ? <AppText color="muted">{item.detail}</AppText> : null}
              {item.sourceMissing ? <AppText color="error">Source record was deleted.</AppText> : null}
              {item.draftState ? <AppText color="muted">Draft is {item.draftState}.</AppText> : null}
              {item.actionState ? <AppText color="muted">Action is {item.actionState}.</AppText> : null}
              {item.draftState === 'draft' ? (
                <Button
                  label="I sent this draft"
                  variant="secondary"
                  onPress={() => {
                    void run(() => records.markDraftSent(item.id));
                  }}
                />
              ) : null}
              {item.kind === 'action' && item.actionState === 'open' ? (
                <Button
                  label="Mark action complete"
                  variant="secondary"
                  onPress={() => {
                    void run(() => records.completeAction(item.id));
                  }}
                />
              ) : null}
            </View>
          ))
        )}
      </Card>
      <Card title="Add a reminder">
        <Button
          label="No linked record"
          variant={reminderDocumentId === null ? 'primary' : 'secondary'}
          onPress={() => setReminderDocumentId(null)}
        />
        {view.overview.records.map((record) => (
          <Button
            key={record.documentId}
            label={record.title}
            variant={reminderDocumentId === record.documentId ? 'primary' : 'secondary'}
            onPress={() => setReminderDocumentId(record.documentId)}
          />
        ))}
        <Field label="Reminder note" value={reminderNote} onChangeText={setReminderNote} />
        <Field label="Due date (YYYY-MM-DD)" value={reminderDue} onChangeText={setReminderDue} placeholder="2026-12-03" />
        <Button
          label="Save reminder"
          variant="secondary"
          onPress={() => {
            const due = Date.parse(`${reminderDue.trim()}T12:00:00`);
            if (!reminderNote.trim() || Number.isNaN(due)) {
              setError('Enter a note and a due date.');
              return;
            }
            void run(async () => {
              const target = reminderDocumentId ?? view.overview.records[0]?.documentId ?? null;
              if (!target) {
                throw new Error('Link a record to this case before saving a reminder.');
              }
              await knowledge.addReminder(target, reminderNote.trim(), due);
              setReminderNote('');
              setReminderDue('');
            });
          }}
        />
        <AppText variant="caption" color="muted">
          Reminders appear on the case timeline. Notifications are not scheduled in this build.
        </AppText>
      </Card>
      <Card title="Add a draft or action">
        <Field label="Draft title" value={draftTitle} onChangeText={setDraftTitle} />
        <Button
          label="Save draft"
          variant="secondary"
          onPress={() => {
            void run(async () => {
              await records.addDraft(id, { title: draftTitle });
              setDraftTitle('');
            });
          }}
        />
        <Field label="Action title" value={actionTitle} onChangeText={setActionTitle} />
        <Button
          label="Save action"
          variant="secondary"
          onPress={() => {
            void run(async () => {
              await records.addAction(id, { title: actionTitle });
              setActionTitle('');
            });
          }}
        />
        <AppText variant="caption" color="muted">
          Drafts stay unsent and actions stay open until you mark them yourself.
        </AppText>
      </Card>
      <Card title="Record an outcome">
        <Button
          label="No linked record"
          variant={documentId === null ? 'primary' : 'secondary'}
          onPress={() => setDocumentId(null)}
        />
        {view.overview.records.map((record) => (
          <Button
            key={record.documentId}
            label={record.title}
            variant={documentId === record.documentId ? 'primary' : 'secondary'}
            onPress={() => setDocumentId(record.documentId)}
          />
        ))}
        {OUTCOME_KINDS.map((item) => (
          <Button
            key={item}
            label={outcomeKindLabel(item)}
            variant={kind === item ? 'primary' : 'secondary'}
            onPress={() => setKind(item)}
          />
        ))}
        {monetary ? (
          <>
            <Field label="Amount" value={amount} onChangeText={setAmount} />
            <Field label="Currency" value={currency} onChangeText={setCurrency} />
            <View style={styles.switchRow}>
              <AppText>Partial amount</AppText>
              <Switch accessibilityLabel="Partial amount" value={partial} onValueChange={setPartial} />
            </View>
            {partial ? <Field label="Original amount" value={originalAmount} onChangeText={setOriginalAmount} /> : null}
            <View style={styles.switchRow}>
              <AppText>Recurring reduction</AppText>
              <Switch accessibilityLabel="Recurring reduction" value={recurring} onValueChange={setRecurring} />
            </View>
            {recurring ? (
              <>
                <Field label="Periods inside the comparison window" value={periods} onChangeText={setPeriods} />
                <Field label="Period name" value={periodUnit} onChangeText={setPeriodUnit} />
              </>
            ) : null}
            <Field label="Baseline name" value={baselineLabel} onChangeText={setBaselineLabel} />
            <Field label="Baseline start" value={baselineStart} onChangeText={setBaselineStart} placeholder="2026-01-01" />
            <Field label="Baseline end" value={baselineEnd} onChangeText={setBaselineEnd} placeholder="2026-01-31" />
            <Field label="Comparison name" value={comparisonLabel} onChangeText={setComparisonLabel} />
            <Field label="Comparison start" value={comparisonStart} onChangeText={setComparisonStart} placeholder="2026-04-01" />
            <Field label="Comparison end" value={comparisonEnd} onChangeText={setComparisonEnd} placeholder="2026-06-30" />
          </>
        ) : null}
        <Field label="Evidence excerpt" value={evidence} onChangeText={setEvidence} />
        <Field label="Note" value={note} onChangeText={setNote} />
        <View style={styles.switchRow}>
          <AppText>I confirm this outcome</AppText>
          <Switch accessibilityLabel="I confirm this outcome" value={confirmed} onValueChange={setConfirmed} />
        </View>
        <Button
          label="Save outcome"
          onPress={() => {
            void run(async () => {
              const baseline = monetary
                ? buildPeriod(baselineLabel, baselineStart, baselineEnd)
                : null;
              const comparison = monetary
                ? buildPeriod(comparisonLabel, comparisonStart, comparisonEnd)
                : null;
              if (monetary && (!baseline || !comparison)) {
                throw new Error('Use a name and dates like 2026-01-01 for both periods.');
              }
              await records.recordOutcome({
                caseId: id,
                documentId,
                kind,
                amount: monetary ? amount : null,
                currency: monetary ? currency : null,
                coverage: partial ? 'partial' : 'full',
                originalAmount: partial ? originalAmount : null,
                recurrence: recurring ? 'recurring' : 'one-off',
                periodsInWindow: recurring ? Number(periods) : null,
                periodUnit: recurring ? periodUnit : null,
                baseline,
                comparison,
                evidenceExcerpt: evidence,
                userConfirmed: confirmed,
                note,
              });
              setAmount('');
              setEvidence('');
              setNote('');
              setConfirmed(false);
            });
          }}
        />
      </Card>
      <AppText variant="title">Outcome history</AppText>
      <LedgerHistoryView
        history={view.history}
        onDelete={(entryId) => {
          void run(() => records.deleteOutcome(entryId));
        }}
        onCorrect={(entryId, nextAmount) => {
          void run(async () => {
            await records.correctOutcome(entryId, { amount: nextAmount });
          });
        }}
      />
      <Button
        label="Delete case"
        variant="ghost"
        onPress={() => {
          void records.deleteCase(id).then(() => router.back());
        }}
      />
    </Screen>
  );
}

function buildPeriod(label: string, start: string, end: string) {
  const startTime = parseDay(start);
  const endTime = parseDay(end);
  if (!label.trim() || startTime === null || endTime === null) {
    return null;
  }
  return { label: label.trim(), start: startTime, end: endTime };
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.block}>
      <AppText variant="caption" color="muted">
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.sm,
  },
  switchRow: {
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
});
