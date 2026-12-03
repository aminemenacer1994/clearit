import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { LedgerHistory, LedgerLine, ValueStage } from '@/records/types';
import { outcomeKindLabel } from '@/records/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';

type LedgerHistoryViewProps = {
  history: LedgerHistory;
  onDelete: (entryId: string) => void;
  onCorrect: (entryId: string, amount: string) => void;
};

const stages: { stage: ValueStage; title: string }[] = [
  { stage: 'estimated', title: 'Estimated' },
  { stage: 'confirmed', title: 'Confirmed' },
  { stage: 'realised', title: 'Realised' },
];

export function LedgerHistoryView({ history, onDelete, onCorrect }: LedgerHistoryViewProps) {
  const issues = history.lines.filter(
    (line) => line.included && (line.kind === 'resolved-issue' || line.kind === 'completed-action'),
  );
  const excluded = history.lines.filter((line) => !line.included);

  return (
    <View style={styles.stack}>
      <AppText color="muted">
        Estimated, confirmed, and realised amounts stay in separate windows. Each total covers only the comparison
        period named on that line.
      </AppText>
      {stages.map((stage) => (
        <StageBlock
          key={stage.stage}
          title={stage.title}
          lines={history.lines.filter((line) => line.included && line.monetary && line.stage === stage.stage)}
          windows={history.windows.filter((window) => window.stage === stage.stage)}
          onDelete={onDelete}
          onCorrect={onCorrect}
        />
      ))}
      <Card title="Resolved issues and completed actions">
        {issues.length === 0 ? <AppText color="muted">None recorded with evidence or your confirmation.</AppText> : null}
        {issues.map((line) => (
          <LineBlock key={line.entryId} line={line} onDelete={onDelete} onCorrect={onCorrect} />
        ))}
      </Card>
      <Card title="Not counted">
        {excluded.length === 0 ? <AppText color="muted">Nothing was left out.</AppText> : null}
        {excluded.map((line) => (
          <LineBlock key={line.entryId} line={line} onDelete={onDelete} onCorrect={onCorrect} />
        ))}
      </Card>
    </View>
  );
}

function StageBlock({
  title,
  lines,
  windows,
  onDelete,
  onCorrect,
}: {
  title: string;
  lines: LedgerLine[];
  windows: LedgerHistory['windows'];
  onDelete: (entryId: string) => void;
  onCorrect: (entryId: string, amount: string) => void;
}) {
  return (
    <Card title={title}>
      {lines.length === 0 ? <AppText color="muted">Nothing in this group yet.</AppText> : null}
      {lines.map((line) => (
        <LineBlock key={line.entryId} line={line} onDelete={onDelete} onCorrect={onCorrect} />
      ))}
      {windows.map((window) => (
        <AppText key={`${window.stage}-${window.comparisonStart}-${window.currency}`} color="muted">
          {window.expression}
        </AppText>
      ))}
    </Card>
  );
}

function LineBlock({
  line,
  onDelete,
  onCorrect,
}: {
  line: LedgerLine;
  onDelete: (entryId: string) => void;
  onCorrect: (entryId: string, amount: string) => void;
}) {
  const { colors } = useTheme();
  const [amount, setAmount] = useState('');

  return (
    <View style={styles.line}>
      <AppText variant="label">{outcomeKindLabel(line.kind)}</AppText>
      <AppText>{line.calculation}</AppText>
      {line.exclusionReason ? <AppText color="warning">{line.exclusionReason}</AppText> : null}
      {line.monetary ? (
        <TextInput
          value={amount}
          onChangeText={setAmount}
          placeholder="Correct the amount"
          placeholderTextColor={colors.muted}
          accessibilityLabel={`Correct amount for ${outcomeKindLabel(line.kind)}`}
          keyboardType="decimal-pad"
          maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />
      ) : null}
      {line.monetary ? (
        <Button
          label="Save amount"
          variant="secondary"
          onPress={() => {
            if (amount.trim()) {
              onCorrect(line.entryId, amount.trim());
            }
          }}
        />
      ) : null}
      <Button
        label="Delete outcome"
        variant="ghost"
        onPress={() => {
          onDelete(line.entryId);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  line: {
    gap: spacing.sm,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
});
