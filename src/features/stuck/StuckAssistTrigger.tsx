import { useState } from 'react';

import { Button } from '@/components/ui';
import { ImStuckSheet } from '@/features/stuck/ImStuckSheet';
import type { StuckContext } from '@/stuck/types';
import type { SwipeIntent } from '@/swipe/types';

type StuckAssistTriggerProps = {
  context: StuckContext;
  onDeckIntent?: (intent: SwipeIntent) => void;
  onRetry?: () => void;
  variant?: 'ghost' | 'secondary';
};

export function StuckAssistTrigger({
  context,
  onDeckIntent,
  onRetry,
  variant = 'ghost',
}: StuckAssistTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        label="I'm stuck"
        variant={variant}
        accessibilityHint="Opens focused help using this screen and your saved record"
        onPress={() => setOpen(true)}
      />
      <ImStuckSheet
        visible={open}
        onClose={() => setOpen(false)}
        context={context}
        onDeckIntent={onDeckIntent}
        onRetry={onRetry}
      />
    </>
  );
}