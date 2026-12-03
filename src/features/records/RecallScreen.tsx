import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, EmptyState, ErrorRecoveryActions, ErrorState, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { FactType } from '@/knowledge/types';
import { useRecords } from '@/features/records/useRecords';
import type { RecallAnswer } from '@/records/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';

const factTypes = ['price', 'date', 'obligation', 'condition'] as const;

export function RecallScreen() {
  const boot = useRecords();
  if (boot.status === 'loading') {
    return (
      <Screen header={<RecallHeader />}>
        <AppText color="muted">Opening your records…</AppText>
      </Screen>
    );
  }
  if (boot.status === 'error') {
    return (
      <Screen header={<RecallHeader />}>
        <ErrorState
          title="Recall is unavailable"
          message="Local records could not be opened."
          action={<ErrorRecoveryActions showHome showBack />}
        />
      </Screen>
    );
  }
  return <RecallReady knowledge={boot.knowledge} records={boot.records} />;
}

function RecallHeader() {
  return (
    <Header
      title="Recall"
      subtitle="Answers use only what is stored on this device."
      leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
    />
  );
}

function RecallReady({
  knowledge,
  records,
}: {
  knowledge: { correctFact: (factId: string, valueText: string) => Promise<void> };
  records: {
    recall: (query: { text?: string; factType?: FactType; factValue?: string }) => Promise<RecallAnswer>;
    deleteFact: (factId: string) => Promise<void>;
    deleteDocument: (documentId: string) => Promise<void>;
  };
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [factType, setFactType] = useState<FactType | null>(null);
  const [factValue, setFactValue] = useState('');
  const [answer, setAnswer] = useState<RecallAnswer | null>(null);
  const [correction, setCorrection] = useState('');
  const [error, setError] = useState('');

  const search = async () => {
    setError('');
    try {
      const next = await records.recall({
        text,
        factType: factType ?? undefined,
        factValue,
      });
      setAnswer(next);
      setCorrection('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Search failed.');
    }
  };

  return (
    <Screen scroll header={<RecallHeader />}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Search words in your records"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Search words"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      <View style={styles.filters}>
        <Button
          label="Any fact"
          variant={factType === null ? 'primary' : 'secondary'}
          onPress={() => setFactType(null)}
        />
        {factTypes.map((type) => (
          <Button
            key={type}
            label={type}
            variant={factType === type ? 'primary' : 'secondary'}
            onPress={() => setFactType(type)}
          />
        ))}
      </View>
      <TextInput
        value={factValue}
        onChangeText={setFactValue}
        placeholder="Fact value, optional"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Fact value"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      <Button label="Search records" onPress={() => void search()} />
      {error ? <AppText color="error">{error}</AppText> : null}
      {answer?.kind === 'not-found' ? <EmptyState title="No stored match" message={answer.text} /> : null}
      {answer?.kind === 'grounded'
        ? answer.hits.map((hit) => (
            <Card key={`${hit.documentId}-${hit.factId ?? 'text'}`} title={hit.title}>
              <View style={[styles.excerpt, { backgroundColor: colors.neutralSurface }]}>
                <AppText>{hit.excerpt}</AppText>
              </View>
              {hit.factType && hit.factValue ? (
                <AppText>
                  {hit.factType}: {hit.factValue}
                </AppText>
              ) : null}
              <AppText variant="caption" color="muted">
                {hit.linked.length === 0
                  ? 'No other records are linked to this one.'
                  : `Linked: ${hit.linked.map((link) => link.title).join(', ')}`}
              </AppText>
              {hit.factId ? (
                <>
                  <TextInput
                    value={correction}
                    onChangeText={setCorrection}
                    placeholder="Correct this fact"
                    placeholderTextColor={colors.muted}
                    accessibilityLabel={`Correct fact from ${hit.title}`}
                    maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
                    style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
                  />
                  <Button
                    label="Save correction"
                    variant="secondary"
                    onPress={() => {
                      if (!hit.factId || !correction.trim()) {
                        return;
                      }
                      void knowledge.correctFact(hit.factId, correction.trim()).then(() => search());
                    }}
                  />
                  <Button
                    label="Delete fact"
                    variant="ghost"
                    onPress={() => {
                      if (!hit.factId) {
                        return;
                      }
                      void records.deleteFact(hit.factId).then(() => search());
                    }}
                  />
                </>
              ) : null}
              <Button
                label="Delete record"
                variant="ghost"
                onPress={() => {
                  void records.deleteDocument(hit.documentId).then(() => search());
                }}
              />
            </Card>
          ))
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  filters: {
    gap: spacing.sm,
  },
  excerpt: {
    borderRadius: radius.button,
    padding: spacing.md,
  },
});
