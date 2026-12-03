import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import type { PendingReview, StoredRelationship } from '@/knowledge/recordMatching';
import { spacing } from '@/theme';

type MatchingPanelProps = {
  knowledge: PersonalKnowledge;
};

export function MatchingPanel({ knowledge }: MatchingPanelProps) {
  const [suggestions, setSuggestions] = useState<StoredRelationship[]>([]);
  const [confirmed, setConfirmed] = useState<StoredRelationship[]>([]);
  const [pending, setPending] = useState<PendingReview[]>([]);
  const [selected, setSelected] = useState<StoredRelationship | null>(null);

  const load = useCallback(async () => {
    const matching = knowledge.matching();
    await matching.sync();
    const rows = await matching.relationships();
    setSuggestions(rows.filter((row) => row.status === 'suggested'));
    setConfirmed(rows.filter((row) => row.status === 'confirmed'));
    setPending(await matching.pendingReviews());
  }, [knowledge]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const closeSheet = () => {
    setSelected(null);
  };

  if (suggestions.length === 0 && confirmed.length === 0 && pending.length === 0) {
    return null;
  }

  return (
    <View style={styles.block}>
      <AppText variant="label">Related documents</AppText>
      {suggestions.map((row) => (
        <Button
          key={row.id}
          label={`Review possible link: ${row.leftTitle}`}
          variant="secondary"
          onPress={() => {
            setSelected(row);
          }}
        />
      ))}
      {confirmed.map((row) => (
        <View key={row.id} style={styles.block}>
          <AppText>
            {row.leftTitle} and {row.rightTitle}
          </AppText>
          <Button
            label="Compare versions"
            onPress={() => {
              router.push(`/changes/relationship/${row.id}`);
            }}
          />
          <Button
            label="Unlink records"
            variant="ghost"
            onPress={() => {
              void knowledge.matching().unlink(row.id).then(() => load());
            }}
          />
        </View>
      ))}
      {pending
        .filter((item) => item.scope === 'document')
        .map((item) => (
          <Button
            key={`${item.scope}-${item.id}`}
            label={`Review changes: ${item.title}`}
            variant="secondary"
            onPress={() => {
              router.push(`/changes/document/${item.id}`);
            }}
          />
        ))}
      <Sheet visible={selected !== null} title="Possible related records" onClose={closeSheet}>
        {selected ? (
          <View style={styles.block}>
            <AppText>
              {selected.leftTitle} and {selected.rightTitle}
            </AppText>
            <AppText color="muted">
              {selected.kind === 'exact-duplicate'
                ? 'The content hash matches. Confirming keeps both records.'
                : 'This is a suggestion. The records stay separate until you confirm.'}
            </AppText>
            {selected.reasons.map((reason) => (
              <AppText key={reason} color="muted">
                {reason}
              </AppText>
            ))}
            <Button
              label="Confirm relationship"
              onPress={() => {
                void knowledge
                  .matching()
                  .confirm(selected.id)
                  .then(async (confirmedLink) => {
                    closeSheet();
                    await load();
                    if (confirmedLink) {
                      router.push(`/changes/relationship/${selected.id}`);
                    }
                  });
              }}
            />
            <Button
              label="Reject relationship"
              variant="secondary"
              onPress={() => {
                void knowledge
                  .matching()
                  .reject(selected.id)
                  .then(async () => {
                    closeSheet();
                    await load();
                  });
              }}
            />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: spacing.sm,
  },
});
