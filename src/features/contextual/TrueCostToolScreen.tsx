import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { applyUserCostValue, computeTrueCost } from '@/contextual/trueCost';
import type { CostLine } from '@/contextual/types';
import { saveContextualResult } from '@/contextual/persistence';
import { EvidencePanel } from '@/features/contextual/EvidencePanel';
import { useToolContext } from '@/features/contextual/useToolContext';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { radius, spacing, textScaling, useTheme } from '@/theme';

export function TrueCostToolScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);
  const entitlements = readEntitlementFixture('pro');
  const compareAlternatives = __DEV__ && isFeatureEnabled(entitlements, 'truecost.compare');
  const canSave = isFeatureEnabled(entitlements, 'truecost.save');
  const [userLines, setUserLines] = useState<CostLine[] | undefined>(undefined);
  const [editingLine, setEditingLine] = useState<CostLine | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const result = useMemo(() => {
    if (boot.status !== 'ready') {
      return null;
    }
    return computeTrueCost(boot.context, {
      userLines,
      compareAlternatives,
    });
  }, [boot, compareAlternatives, userLines]);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="TrueCost"
            subtitle="Calculating…"
            leading={<HeaderBackButton accessibilityLabel="Back" />}
          />
        }>
        <AppText color="muted">Loading record context…</AppText>
      </Screen>
    );
  }

  if (boot.status === 'error' || !result) {
    return (
      <Screen header={<Header title="TrueCost" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="Record unavailable"
          message="Open a library record with charges, then try again."
          action={<ErrorRecoveryActions showLibrary />}
        />
      </Screen>
    );
  }

  const summary = `Committed (incl. one-offs where known): ${result.committedTotal}\nEstimated 12-month (incl. intro if stated): ${result.estimatedFutureTotal}`;

  return (
    <Screen
      scroll
      header={
        <Header
          title="TrueCost"
          subtitle={boot.context.title}
          leading={
            <IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />
          }
        />
      }>
      <Card title="Totals">
        <AppText variant="label">Committed</AppText>
        <AppText>{result.committedTotal}</AppText>
        <AppText variant="label">Estimated future</AppText>
        <AppText color="muted">{result.estimatedFutureTotal}</AppText>
        {result.currencyConflict ? (
          <AppText color="warning">Multiple currencies detected in this record.</AppText>
        ) : null}
      </Card>

      {result.warnings.map((warning) => (
        <AppText key={warning} variant="caption" color="warning">
          {warning}
        </AppText>
      ))}

      <View style={styles.section}>
        <AppText variant="label">Cost lines</AppText>
        {result.lines.map((line) => (
          <View key={line.id} style={styles.lineRow}>
            <AppText>{line.label}</AppText>
            <AppText color="muted">
              {line.amount ? `${line.currency ?? ''}${line.amount}` : 'Missing amount'}
              {line.uncertain ? ' · estimated' : ''}
            </AppText>
            {!line.amount ? (
              <Button
                label="Enter amount"
                variant="ghost"
                onPress={() => {
                  setEditingLine(line);
                  setEditAmount('');
                }}
              />
            ) : null}
          </View>
        ))}
      </View>

      <Button label="Show calculation breakdown" variant="secondary" onPress={() => setDetailsOpen(true)} />

      {result.alternatives.length > 0 ? (
        <Card title="Compatible alternatives (fixture)">
          {result.alternatives.map((alt) => (
            <View key={alt.id} style={styles.lineRow}>
              <AppText variant="label">{alt.label}</AppText>
              <AppText color="muted">
                Committed {alt.currency}
                {alt.monthlyCommitted}/mo · Est. {alt.currency}
                {alt.monthlyEstimated}/mo
              </AppText>
              <AppText variant="caption" color="muted">
                {alt.note}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      <Button
        label="Save summary on device"
        variant="secondary"
        disabled={!canSave}
        onPress={() => {
          void saveContextualResult({
            tool: 'truecost',
            documentId: boot.context.documentId,
            title: `TrueCost — ${boot.context.title}`,
            body: summary,
          }).then(() => setSavedNote('Saved on this device only.'));
        }}
      />
      {savedNote ? (
        <AppText variant="caption" color="muted">
          {savedNote}
        </AppText>
      ) : null}

      <Sheet visible={detailsOpen} title="Breakdown and assumptions" onClose={() => setDetailsOpen(false)}>
        {result.assumptions.map((item) => (
          <AppText key={item.id} color="muted">
            {item.label}: {item.value}
          </AppText>
        ))}
        {result.breakdown.map((line) => (
          <View key={line.id} style={styles.lineRow}>
            <AppText variant="label">{line.label}</AppText>
            <AppText color="muted">
              {line.expression} = {line.result} ({line.committed ? 'committed' : 'estimated'})
            </AppText>
          </View>
        ))}
        <EvidencePanel
          items={result.lines
            .filter((line) => line.sourceExcerpt)
            .map((line) => ({
              id: line.id,
              label: line.label,
              excerpt: line.sourceExcerpt ?? '',
              uncertain: line.uncertain,
            }))}
        />
        <Button label="Close" variant="secondary" onPress={() => setDetailsOpen(false)} />
      </Sheet>

      <Sheet
        visible={!!editingLine}
        title="Enter missing value"
        onClose={() => {
          setEditingLine(null);
        }}>
        <TextInput
          value={editAmount}
          onChangeText={setEditAmount}
          placeholder="Amount"
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Cost amount"
          maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />
        <Button
          label="Apply"
          onPress={() => {
            if (!editingLine) {
              return;
            }
            const base = userLines ?? result.lines;
            setUserLines(applyUserCostValue(base, editingLine.id, editAmount, editingLine.currency ?? result.currency ?? '£'));
            setEditingLine(null);
          }}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm,
  },
  lineRow: {
    gap: spacing.xs,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
});