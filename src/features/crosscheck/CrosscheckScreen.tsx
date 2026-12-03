import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState } from 'react';

import { crosscheck, hasComparableFields, kindLabel } from '@/crosscheck/compare';
import type { SelectedRecord } from '@/crosscheck/types';
import { Button, Card, EmptyState, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { ComparisonColumns, differenceTitle } from '@/features/crosscheck/ComparisonColumns';
import { VerifySection } from '@/features/crosscheck/VerifySection';
import { crosscheckFixtures, crosscheckPresets, type CrosscheckPreset } from '@/fixtures/crosscheckDocuments';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';

const PRESET_LABELS: { id: CrosscheckPreset; label: string }[] = [
  { id: 'quote-invoice', label: 'Quote versus invoice' },
  { id: 'contract-bill', label: 'Contract versus bill' },
  { id: 'terms', label: 'Old versus new terms' },
  { id: 'estimate-charge', label: 'Estimate versus final charge' },
];

export function CrosscheckScreen() {
  const params = useLocalSearchParams<{ preset?: string | string[]; focus?: string | string[] }>();
  const [selected, setSelected] = useState<string[]>(() =>
    initialSelection(routeParam(params.preset), routeParam(params.focus)),
  );
  const [library, setLibrary] = useState<SelectedRecord[]>([]);
  const [libraryNote, setLibraryNote] = useState<string | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    let cancelled = false;
    let active: { close: () => Promise<void> } | null = null;
    openKnowledgeEngine()
      .then(async (opened) => {
        if (cancelled) {
          await opened.close();
          return;
        }
        active = opened;
        const rows = await opened.knowledge.searchLibrary({ query: '' });
        const loaded: SelectedRecord[] = [];
        for (const row of rows) {
          if (cancelled) {
            return;
          }
          const text = await opened.knowledge.readLatestExtractedText(row.documentId);
          if (text) {
            loaded.push({ id: row.documentId, title: row.title, text });
          }
        }
        if (cancelled) {
          return;
        }
        setLibrary(loaded);
        setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setPhase('unavailable');
          setLibraryNote(
            __DEV__
              ? 'Records on this device could not be opened. Bundled samples are still available.'
              : 'Records on this device could not be opened.',
          );
        }
      });
    return () => {
      cancelled = true;
      void active?.close();
    };
  }, []);

  const bundled: SelectedRecord[] = __DEV__
    ? crosscheckFixtures.map((fixture) => ({
        id: fixture.id,
        title: fixture.title,
        text: fixture.text,
      }))
    : [];
  const bundledIds = new Set(bundled.map((record) => record.id));
  const records = [...bundled, ...library.filter((record) => !bundledIds.has(record.id))];
  const knownIds = new Set(records.map((record) => record.id));
  const visibleSelected = phase === 'loading' ? selected : selected.filter((id) => knownIds.has(id));
  const chosen = records.filter((record) => visibleSelected.includes(record.id));
  const report = chosen.length >= 2 ? crosscheck(chosen) : null;
  const material = report?.differences.filter((difference) => difference.material) ?? [];
  const uncertain = report?.differences.filter((difference) => !difference.material) ?? [];

  const toggle = (id: string) => {
    setSelected((current) => {
      const base = phase === 'loading' ? current : current.filter((item) => knownIds.has(item));
      return base.includes(id) ? base.filter((item) => item !== id) : [...base, id];
    });
  };

  return (
    <Screen
      scroll
      header={
        <Header
          title="Crosscheck"
          subtitle={report?.pairLabel ?? 'Select records'}
          leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
        />
      }>
      <AppText color="muted">
        Choose two or more records. ClearIt compares only those records and links each difference to the line it came
        from.
      </AppText>
      {__DEV__
        ? PRESET_LABELS.map((preset) => (
            <Button
              key={preset.id}
              label={preset.label}
              variant="secondary"
              accessibilityHint="Selects this pair of bundled sample records"
              onPress={() => {
                setSelected([...crosscheckPresets[preset.id]]);
              }}
            />
          ))
        : null}
      <AppText variant="label">{visibleSelected.length} selected</AppText>
      {records.map((record) => {
        const on = visibleSelected.includes(record.id);
        return (
          <Button
            key={record.id}
            label={on ? `${record.title} · selected` : record.title}
            variant={on ? 'primary' : 'secondary'}
            accessibilityHint={on ? 'Selected for comparison. Activates to remove it.' : 'Not selected. Activates to include it.'}
            onPress={() => toggle(record.id)}
          />
        );
      })}
      {libraryNote ? <AppText color="error">{libraryNote}</AppText> : null}
      {records.length === 0 && phase === 'loading' ? (
        <EmptyState title="Opening records" message="ClearIt is reading records stored on this device." />
      ) : records.length === 0 && phase === 'ready' ? (
        <EmptyState
          title="No records to compare"
          message="Save at least two records on this device, then select them here. Nothing was filled in."
        />
      ) : !report ? (
        <EmptyState title="Select at least two records" message="A comparison starts only after you explicitly select the records." />
      ) : (
        <>
          <AppText color="muted">{report.boundary}</AppText>
          <ComparisonColumns records={report.records} />
          {!hasComparableFields(report.records) ? (
            <EmptyState
              title="No comparable lines"
              message="ClearIt compares stated line items, fees, dates, and conditions. These records do not state them, so nothing was filled in."
            />
          ) : material.length === 0 ? (
            <EmptyState
              title="No material differences"
              message="The compared figures and wording match, or a value was left uncompared because it could not be read. Nothing was filled in."
            />
          ) : (
            material.map((difference) => (
              <Card key={difference.id} title={`${kindLabel(difference.kind)} · ${differenceTitle(difference.field, difference.label)}`}>
                <AppText>{difference.reason}</AppText>
                {difference.values.map((value) => (
                  <AppText key={value.recordId} color={value.display ? 'text' : 'warning'}>
                    {value.recordTitle}: {value.display ?? 'Not stated'}
                    {value.excerpt ? ` — ${value.excerpt}` : ''}
                  </AppText>
                ))}
              </Card>
            ))
          )}
          {uncertain.length > 0 ? (
            <Card title="Not compared">
              {uncertain.map((difference) => (
                <AppText key={difference.id} color="error">
                  {differenceTitle(difference.field, difference.label)}. {difference.reason}
                </AppText>
              ))}
            </Card>
          ) : null}
        </>
      )}
      <VerifySection />
    </Screen>
  );
}

function routeParam(value: string | string[] | undefined): string | undefined {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first || first.trim() === '') {
    return undefined;
  }
  return first;
}

function isPreset(value: string): value is CrosscheckPreset {
  return Object.hasOwn(crosscheckPresets, value);
}

function initialSelection(preset: string | undefined, focus: string | undefined): string[] {
  const fromPreset = __DEV__ && preset && isPreset(preset) ? [...crosscheckPresets[preset]] : [];
  if (focus && !fromPreset.includes(focus)) {
    fromPreset.push(focus);
  }
  return fromPreset;
}
