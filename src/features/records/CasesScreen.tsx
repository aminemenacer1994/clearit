import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { Button, EmptyState, ErrorRecoveryActions, ErrorState, Header, IconButton, ListItem, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { useRecords } from '@/features/records/useRecords';
import type { CaseRecord } from '@/records/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';

export function CasesScreen() {
  const boot = useRecords();
  if (boot.status === 'loading') {
    return (
      <Screen header={<CasesHeader />}>
        <AppText color="muted">Opening your cases…</AppText>
      </Screen>
    );
  }
  if (boot.status === 'error') {
    return (
      <Screen header={<CasesHeader />}>
        <ErrorState
          title="Cases are unavailable"
          message="Local records could not be opened."
          action={<ErrorRecoveryActions showHome showBack />}
        />
      </Screen>
    );
  }
  return <CasesReady records={boot.records} />;
}

function CasesHeader() {
  return (
    <Header
      title="Cases"
      subtitle="Collections you link yourself."
      leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
    />
  );
}

function CasesReady({
  records,
}: {
  records: {
    listCases: () => Promise<CaseRecord[]>;
    createCase: (title: string) => Promise<string>;
  };
}) {
  const { colors } = useTheme();
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    records
      .listCases()
      .then((next) => {
        if (!cancelled) {
          setCases(next);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Cases could not be loaded.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [records]);

  return (
    <Screen scroll header={<CasesHeader />}>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Case title"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Case title"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      <Button
        label="Create case"
        onPress={() => {
          void records
            .createCase(title)
            .then(async (id) => {
              setTitle('');
              setError('');
              router.push(`/cases/${id}`);
            })
            .catch((caught: unknown) => {
              setError(caught instanceof Error ? caught.message : 'The case was not created.');
            });
        }}
      />
      {error ? <AppText color="error">{error}</AppText> : null}
      {cases.length === 0 ? (
        <EmptyState title="No cases yet" message="Create one, then link the records that belong together." />
      ) : (
        cases.map((item) => (
          <ListItem
            key={item.id}
            title={item.title}
            subtitle={item.status}
            accessibilityHint="Opens the case timeline and outcome history"
            onPress={() => {
              router.push(`/cases/${item.id}`);
            }}
          />
        ))
      )}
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
});
