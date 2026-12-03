import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { useStuckRecovery } from '@/features/stuck/useStuckRecovery';
import { STUCK_BARRIER_SPECS } from '@/stuck/barriers';
import { resolveStuckRecoveries, suggestBarrierForSurface } from '@/stuck/resolve';
import type { StuckBarrierId, StuckContext } from '@/stuck/types';
import type { SwipeIntent } from '@/swipe/types';
import { spacing } from '@/theme';

type ImStuckSheetProps = {
  visible: boolean;
  onClose: () => void;
  context: StuckContext;
  initialBarrier?: StuckBarrierId | null;
  onDeckIntent?: (intent: SwipeIntent) => void;
  onRetry?: () => void;
};

export function ImStuckSheet({
  visible,
  onClose,
  context,
  initialBarrier,
  onDeckIntent,
  onRetry,
}: ImStuckSheetProps) {
  const [pickedBarrier, setPickedBarrier] = useState<StuckBarrierId | null>(null);
  const runRecovery = useStuckRecovery({
    onDeckIntent,
    onRetry,
    onResume: () => {
      setPickedBarrier(null);
      onClose();
    },
  });

  const suggested = useMemo(() => suggestBarrierForSurface(context), [context]);
  const barrier = pickedBarrier ?? initialBarrier ?? null;

  const recoveries = barrier ? resolveStuckRecoveries(barrier, context) : [];

  const dismiss = () => {
    setPickedBarrier(null);
    onClose();
  };

  return (
    <Sheet visible={visible} title={barrier ? "Here's what can help" : "I'm stuck"} onClose={dismiss}>
      {!barrier ? (
        <View style={styles.stack}>
          <AppText color="muted">
            Uses this screen and your saved record when available. ClearIt will not ask you to retype what it already has.
          </AppText>
          {context.surface === 'error' ? (
            <AppText variant="caption" color="info">
              This looks like something failed to load — not confusing wording. Pick technical help if a retry is what you need.
            </AppText>
          ) : null}
          {STUCK_BARRIER_SPECS.map((spec) => (
            <Button
              key={spec.id}
              label={spec.label}
              variant={spec.id === suggested ? 'primary' : 'secondary'}
              accessibilityHint={spec.shortHint}
              onPress={() => setPickedBarrier(spec.id)}
            />
          ))}
          <Button label="Not now" variant="ghost" onPress={dismiss} />
        </View>
      ) : (
        <View style={styles.stack}>
          <AppText variant="label">{STUCK_BARRIER_SPECS.find((b) => b.id === barrier)?.label}</AppText>
          {recoveries.some((a) => a.alternateApproach) ? (
            <AppText variant="caption" color="muted">
              Simpler wording is already showing. These options change approach while keeping warnings and conditions intact.
            </AppText>
          ) : null}
          {recoveries.map((action) =>
            action.kind === 'resume' ? (
              <Button
                key={action.id}
                label={action.label}
                variant="ghost"
                accessibilityHint={action.hint}
                onPress={() => runRecovery(action)}
              />
            ) : (
              <Button
                key={action.id}
                label={action.label}
                variant="secondary"
                accessibilityHint={action.hint}
                onPress={() => runRecovery(action)}
              />
            ),
          )}
          <Button label="Choose a different blocker" variant="ghost" onPress={() => setPickedBarrier(null)} />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.sm,
  },
});