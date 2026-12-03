import { ScrollView, StyleSheet, View } from 'react-native';

import { fieldLabel } from '@/crosscheck/compare';
import type { ExtractedRecord } from '@/crosscheck/types';
import { Card } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { spacing } from '@/theme';

type ComparisonColumnsProps = {
  records: ExtractedRecord[];
};

export function ComparisonColumns({ records }: ComparisonColumnsProps) {
  return (
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator
      accessibilityLabel="Side-by-side comparison"
      accessibilityHint="Swipe sideways to move between records"
      contentContainerStyle={styles.row}>
      {records.map((record) => (
        <View key={record.id} style={styles.column}>
          <Card title={record.title}>
            <AppText variant="caption" color="muted">
              {roleName(record.role)}
              {record.issuedText ? ` · Issued ${record.issuedText}` : ''}
            </AppText>
            <ColumnLines title="Line items" lines={record.items.map(itemLine)} />
            <ColumnLines title="Fees" lines={record.fees.map((fee) => `${fee.label}: ${fee.text ?? 'Amount not stated'}`)} />
            <ColumnLines title="Dates" lines={record.dates.map((date) => `${date.label}: ${date.text}`)} />
            <ColumnLines title="Conditions" lines={record.conditions.map((condition) => `${condition.label}: ${condition.text}`)} />
          </Card>
        </View>
      ))}
    </ScrollView>
  );
}

function ColumnLines({ title, lines }: { title: string; lines: string[] }) {
  return (
    <View>
      <AppText variant="label">{title}</AppText>
      {lines.length === 0 ? (
        <AppText color="muted">None stated</AppText>
      ) : (
        lines.map((line, index) => <AppText key={`${title}-${index}`}>{line}</AppText>)
      )}
    </View>
  );
}

function itemLine(item: ExtractedRecord['items'][number]): string {
  const parts = [item.label];
  if (item.quantityText) {
    parts.push(`qty ${item.quantityText}`);
  }
  if (item.unitText) {
    parts.push(item.unitText);
  }
  if (item.lineText) {
    parts.push(`line ${item.lineText}`);
  }
  if (item.condition) {
    parts.push(item.condition);
  }
  return parts.join(' · ');
}

function roleName(role: ExtractedRecord['role']): string {
  if (role === 'unspecified') {
    return 'Record';
  }
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function differenceTitle(field: Parameters<typeof fieldLabel>[0], label: string): string {
  return `${fieldLabel(field)} · ${label}`;
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  column: {
    width: 280,
  },
});
