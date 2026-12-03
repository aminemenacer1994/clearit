import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, EmptyState, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, LoadingState, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { buildDailyClear, type DailyClearPlan } from '@/dailyClear/buildDailyClear';
import { readLastDailyClearAt, writeLastDailyClearAt } from '@/dailyClear/persistence';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { LocalRecords } from '@/records/store';
import { spacing } from '@/theme';

export function DailyClearScreen() {
  const [boot, setBoot] = useState<'loading' | 'ready' | 'error'>('loading');
  const [plan, setPlan] = useState<DailyClearPlan | null>(null);
  const [lastClearedAt, setLastClearedAt] = useState<number | null>(null);
  const [knowledge, setKnowledge] = useState<PersonalKnowledge | null>(null);
  const [records, setRecords] = useState<LocalRecords | null>(null);

  const reload = useCallback(async (know: PersonalKnowledge, recs: LocalRecords) => {
    setPlan(await buildDailyClear(know, recs));
    setLastClearedAt(await readLastDailyClearAt());
  }, []);

  useEffect(() => {
    let cancelled = false;
    let active: { close: () => Promise<void> } | null = null;
    openKnowledgeEngine()
      .then(async (opened) => {
        active = opened;
        const recs = opened.knowledge.records();
        if (cancelled) {
          await opened.close();
          return;
        }
        setKnowledge(opened.knowledge);
        setRecords(recs);
        await reload(opened.knowledge, recs);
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

  if (boot === 'loading') {
    return (
      <Screen header={<Header title="Daily Clear" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <LoadingState message="Gathering today’s items…" />
      </Screen>
    );
  }

  if (boot === 'error' || !knowledge || !records || !plan) {
    return (
      <Screen header={<Header title="Daily Clear" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="Daily Clear unavailable"
          message="Local records could not be opened."
          action={<ErrorRecoveryActions showHome showBack />}
        />
      </Screen>
    );
  }

  const empty = plan.sections.length === 0;

  return (
    <Screen
      scroll
      header={
        <Header
          title="Daily Clear"
          subtitle="What still needs you today."
          leading={<HeaderBackButton accessibilityLabel="Back" />}
        />
      }>
      {lastClearedAt ? (
        <AppText variant="caption" color="muted">
          Last marked clear: {new Date(lastClearedAt).toLocaleString()}
        </AppText>
      ) : null}
      {empty ? (
        <EmptyState title="Clear for now" message="Nothing is waiting on this device today." />
      ) : (
        plan.sections.map((section, index) => (
          <Card key={section.title} title={section.title} tone={index % 2 === 0 ? 'frosted' : 'sage'}>
            {section.items.map((item) => (
              <View key={item.id} style={styles.row}>
                <AppText variant="body">{item.label}</AppText>
                {item.detail ? (
                  <AppText variant="caption" color="muted">
                    {item.detail}
                  </AppText>
                ) : null}
              </View>
            ))}
          </Card>
        ))
      )}
      {!empty && plan.nextActions.length > 0 ? (
        <Card title="What you can do next" tone="surface" elevated={false}>
          {plan.nextActions.map((action) => (
            <AppText key={action} variant="body" color="muted">
              {action}
            </AppText>
          ))}
        </Card>
      ) : null}
      <Button
        label="Finished for today"
        onPress={() => {
          void writeLastDailyClearAt(Date.now()).then(async () => {
            setLastClearedAt(Date.now());
            await reload(knowledge, records);
          });
        }}
      />
      <View style={styles.secondaryRow}>
        <Button label="Library" variant="secondary" compact onPress={() => router.push('/library')} />
        <Button label="Cases" variant="secondary" compact onPress={() => router.push('/cases')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});