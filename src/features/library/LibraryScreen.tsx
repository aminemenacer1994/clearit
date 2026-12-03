import { router } from 'expo-router';
import { ChevronLeft, FileText } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import {
  Button,
  EmptyState,
  ErrorRecoveryActions,
  ErrorState,
  Header,
  HeaderBackButton,
  IconButton,
  ListItem,
  LoadingState,
  MainTabs,
  Screen,
} from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { LibraryRecord, PersonalKnowledge, StoredFact } from '@/knowledge/PersonalKnowledge';
import type { EncryptionReport, FactType } from '@/knowledge/types';
import { DocumentReviewSummary } from '@/features/intent/DocumentReviewSummary';
import { StuckAssistTrigger } from '@/features/stuck/StuckAssistTrigger';
import { UserIntentionPicker } from '@/features/intent/UserIntentionPicker';
import { inferSuggestedIntentions } from '@/intent/infer';
import { readDocumentIntention, writeDocumentIntention } from '@/intent/persistence';
import { resolveIntentActions } from '@/intent/resolve';
import type { UserIntentionId } from '@/intent/types';
import { MatchingPanel } from '@/features/matching/MatchingPanel';
import { prepareContextualFixtures } from '@/fixtures/prepareContextualFixtures';
import { sampleDeckCards } from '@/fixtures/deck';
import { prepareSampleDeck } from '@/knowledge/sampleDeck';
import { prepareSampleMatches } from '@/matching/sampleMatches';
import { radius, spacing, textScaling, useTheme } from '@/theme';

type LibraryFilterId = 'all' | 'bookmarked' | 'reviewed' | 'unresolved';

const libraryFilters = [
  ['all', 'All'],
  ['bookmarked', 'Bookmarked'],
  ['reviewed', 'Reviewed'],
  ['unresolved', 'Unresolved'],
] as const;

export function LibraryScreen() {
  const { colors } = useTheme();
  const [boot, setBoot] = useState<'loading' | 'ready' | 'error'>('loading');
  const [records, setRecords] = useState<LibraryRecord[]>([]);
  const [facts, setFacts] = useState<StoredFact[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilterId>('all');
  const [encryption, setEncryption] = useState<EncryptionReport | null>(null);
  const [knowledge, setKnowledge] = useState<PersonalKnowledge | null>(null);
  const [analytics, setAnalytics] = useState<{
    record: (name: 'library_opened' | 'search_performed' | 'export_completed' | 'deletion_completed') => Promise<void>;
  } | null>(null);
  const [correction, setCorrection] = useState('');
  const [correctingFactId, setCorrectingFactId] = useState<string | null>(null);
  const [reminderNote, setReminderNote] = useState('');
  const [reminderDue, setReminderDue] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailCards, setDetailCards] = useState<Awaited<ReturnType<PersonalKnowledge['loadDeckCards']>>>([]);
  const [documentIntention, setDocumentIntention] = useState<UserIntentionId | null>(null);

  const detailIntentActions = useMemo(
  () =>
      resolveIntentActions({
        userIntention: documentIntention,
        suggestedIntentions: inferSuggestedIntentions({ cards: detailCards }),
        cards: detailCards,
      }),
    [detailCards, documentIntention],
  );

  const reload = useCallback(
    async (engine: PersonalKnowledge, nextQuery: string, nextFilter: LibraryFilterId) => {
      const list = await engine.searchLibrary({
        query: nextQuery,
        bookmarked: nextFilter === 'bookmarked' ? true : undefined,
        reviewStatus: nextFilter === 'reviewed' ? 'reviewed' : undefined,
        resolutionStatus: nextFilter === 'unresolved' ? 'unresolved' : undefined,
      });
      setRecords(list);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let active: { close: () => Promise<void> } | null = null;
    openKnowledgeEngine()
      .then(async (opened) => {
        active = opened;
        await opened.analytics.record('library_opened');
        if (cancelled) {
          await opened.close();
          return;
        }
        setKnowledge(opened.knowledge);
        setAnalytics(opened.analytics);
        setEncryption(opened.encryption);
        await reload(opened.knowledge, '', 'all');
        setBoot('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setBoot('error');
        }
      });
    return () => {
      cancelled = true;
      void active?.close();
    };
  }, [reload]);

  const applyFilter = async (nextFilter: LibraryFilterId, nextQuery = query) => {
    if (!knowledge) {
      return;
    }
    setFilter(nextFilter);
    setQuery(nextQuery);
    if (nextQuery.trim()) {
      await analytics?.record('search_performed');
    }
    await reload(knowledge, nextQuery, nextFilter);
  };

  const openRecord = async (documentId: string) => {
    if (!knowledge) {
      return;
    }
    setSelectedId(documentId);
    const stored = await knowledge.listFacts(documentId);
    setFacts(stored);
    const cards = await knowledge.loadDeckCards(documentId);
    setDetailCards(cards);
    setDocumentIntention(await readDocumentIntention(documentId));
    setDetailsOpen(false);
    setCorrection('');
    setCorrectingFactId(stored[0]?.id ?? null);
    setReminderNote('');
    setReminderDue('');
  };

  const loadDevSamples = async () => {
    if (!knowledge) {
      return;
    }
    setActionMessage(null);
    await prepareSampleDeck(knowledge, sampleDeckCards);
    await prepareSampleMatches(knowledge);
    await prepareContextualFixtures(knowledge);
    await reload(knowledge, query, filter);
    setActionMessage('Development samples loaded.');
  };

  if (boot === 'loading') {
    return (
      <Screen
        header={<Header title="Library" leading={<HeaderBackButton accessibilityLabel="Back to home" />} />}
        footer={<MainTabs />}>
        <LoadingState message="Opening your documents…" />
      </Screen>
    );
  }

  if (boot === 'error' || !knowledge || !encryption) {
    return (
      <Screen
        header={<Header title="Library" leading={<HeaderBackButton accessibilityLabel="Back to home" />} />}
        footer={<MainTabs />}>
        <ErrorState
          title="Library is unavailable"
          message="Documents on this device could not be opened. Nothing was sent away."
          action={<ErrorRecoveryActions showLibrary={false} showHome showBack={false} />}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Library"
          leading={
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Back to home"
              onPress={() => {
                router.back();
              }}
            />
          }
        />
      }
      footer={<MainTabs />}>
      {encryption.databaseEncrypted ? null : (
        <View style={[styles.notice, { backgroundColor: colors.warningSurface }]}>
          <AppText variant="caption" color="warning">
            Private documents are not stored on this install yet.
          </AppText>
        </View>
      )}
      <TextInput
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => {
          void applyFilter(filter, query);
        }}
        placeholder="Search"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Search documents"
        returnKeyType="search"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      <View style={styles.filters}>
        {libraryFilters.map(([item, label]) => {
          const selected = filter === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
              onPress={() => {
                void applyFilter(item);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}>
              <AppText variant="label" color={selected ? 'onPrimary' : 'text'}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {__DEV__ ? (
        <Button label="Load development samples" variant="ghost" onPress={() => void loadDevSamples()} />
      ) : null}
      <MatchingPanel knowledge={knowledge} />
      {records.length >= 2 ? (
        <Button
          label="Compare documents"
          variant="secondary"
          accessibilityHint="Opens a side-by-side comparison. Choose at least two documents there."
          onPress={() => {
            router.push({
              pathname: '/tools/crosscheck',
              params: selectedId ? { focus: selectedId } : {},
            });
          }}
        />
      ) : null}
      {records.length === 0 ? (
        <EmptyState
          title="Nothing here yet"
          message={
            encryption.syntheticOnly
              ? 'Private documents are not stored on this install yet. Try the example on Home.'
              : 'Capture a document to keep your first one here.'
          }
        />
      ) : (
        records.map((record) => (
          <ListItem
            key={record.documentId}
            title={record.title}
            subtitle={recordLine(record)}
            leading={
              <View style={[styles.docIcon, { backgroundColor: colors.sage }]}>
                <FileText color={colors.primary} size={18} strokeWidth={2} accessibilityElementsHidden />
              </View>
            }
            onPress={() => {
              void openRecord(record.documentId);
            }}
          />
        ))
      )}
      {selectedId ? (
        <View style={styles.facts}>
          <Button
            label="Read"
            accessibilityHint="Read this document one point at a time"
            onPress={() => {
              router.push(`/record/${selectedId}`);
            }}
          />
          <Button
            label={detailsOpen ? 'Hide details' : 'Details and follow-up'}
            variant="secondary"
            onPress={() => {
              setDetailsOpen((open) => !open);
            }}
          />
          {detailsOpen ? (
            <>
              <UserIntentionPicker
                compact
                value={documentIntention}
                onChange={(next) => {
                  setDocumentIntention(next);
                  void writeDocumentIntention(selectedId, next);
                }}
              />
              <DocumentReviewSummary
                variant="record"
                recordReviewStatus={records.find((r) => r.documentId === selectedId)?.reviewStatus ?? 'none'}
                cards={detailCards}
                bookmarks={{}}
                documentId={selectedId}
                resolved={detailIntentActions}
              />
              <StuckAssistTrigger
                context={{
                  surface: 'library',
                  documentId: selectedId,
                }}
              />
              <AppText variant="label">Details</AppText>
              {facts.length === 0 ? <AppText color="muted">No details on the latest version.</AppText> : null}
              {facts.map((fact) => (
                <ListItem
                  key={fact.id}
                  title={fact.corrupt ? 'Unreadable value' : fact.valueText}
                  subtitle={fact.userCorrected ? `${factLabel(fact.factType)} · Corrected` : factLabel(fact.factType)}
                  onPress={() => {
                    setCorrectingFactId(fact.id);
                  }}
                />
              ))}
          <TextInput
            value={correction}
            onChangeText={setCorrection}
            placeholder={
              correctingFactId
                ? 'Enter the corrected value'
                : facts.length
                  ? 'Choose a fact above, then enter the corrected value'
                  : 'No facts to correct'
            }
            placeholderTextColor={colors.muted}
            accessibilityLabel="Corrected fact value"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <Button
            label="Save correction"
            variant="secondary"
            disabled={!correctingFactId || !correction.trim()}
            onPress={() => {
              if (!correctingFactId || !correction.trim()) {
                return;
              }
              void knowledge.correctFact(correctingFactId, correction.trim()).then(async () => {
                setCorrection('');
                await openRecord(selectedId);
              });
            }}
          />
          <Button
            label="Mark as finished"
            variant="secondary"
            accessibilityHint="Finishes this document. Reading it does not do this by itself."
            onPress={() => {
              Alert.alert(
                'Mark this document finished?',
                'Use this when you are done with it. Reading the points does not finish it by itself.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Mark finished',
                    onPress: () => {
                      void knowledge.markDocumentResolved(selectedId).then(async () => {
                        await reload(knowledge, query, filter);
                        await openRecord(selectedId);
                      });
                    },
                  },
                ],
              );
            }}
          />
          <AppText variant="label">Reminder</AppText>
          <TextInput
            value={reminderNote}
            onChangeText={setReminderNote}
            placeholder="What to follow up"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Reminder note"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <TextInput
            value={reminderDue}
            onChangeText={setReminderDue}
            placeholder="Due date YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Reminder due date"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <Button
            label="Save reminder"
            variant="secondary"
            onPress={() => {
              const due = Date.parse(`${reminderDue.trim()}T12:00:00`);
              if (!reminderNote.trim() || Number.isNaN(due)) {
                setActionMessage('Enter a note and a date like 2026-12-03.');
                return;
              }
              void knowledge.addReminder(selectedId, reminderNote.trim(), due).then(() => {
                setReminderNote('');
                setReminderDue('');
                setActionMessage('Reminder saved on this device. It will show in Daily Clear. This install does not send alerts.');
              });
            }}
          />
            </>
          ) : null}
        </View>
      ) : null}
      {actionMessage ? <AppText color="error">{actionMessage}</AppText> : null}
    </Screen>
  );
}

function recordLine(record: LibraryRecord): string {
  const who = record.organisationName ?? 'Not linked';
  const read =
    record.reviewStatus === 'reviewed'
      ? 'Read'
      : record.reviewStatus === 'mixed'
        ? 'Partly read'
        : record.reviewStatus === 'unreviewed'
          ? 'Not read yet'
          : 'No points yet';
  const finished = record.resolutionStatus === 'resolved' ? ' · Finished' : '';
  return `${who} · ${read}${finished}`;
}

function factLabel(factType: FactType): string {
  if (factType === 'price') {
    return 'Amount';
  }
  if (factType === 'date') {
    return 'Date';
  }
  if (factType === 'obligation') {
    return 'Commitment';
  }
  return 'Condition';
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: radius.button,
    padding: spacing.md,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: spacing.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderRadius: radius.button,
  },
  docIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facts: {
    gap: spacing.sm,
  },
});
