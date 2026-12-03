import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import type { FeatureKey } from '@/entitlements/types';
import { spacing } from '@/theme';

type ToolId = Extract<FeatureKey, 'reply' | 'ask' | 'truecost' | 'protect' | 'forms' | 'decision'>;

const routes = {
  reply: '/tools/reply',
  ask: '/tools/ask',
  truecost: '/tools/truecost',
  protect: '/tools/protect',
  forms: '/tools/forms',
  decision: '/tools/decision',
} as const;

const tools: { id: ToolId; label: string; hint: string }[] = [
  { id: 'reply', label: 'Write a reply', hint: 'Draft a response from this document' },
  { id: 'ask', label: 'Ask about this', hint: 'Questions this document can answer' },
  { id: 'truecost', label: 'See the cost', hint: 'Amounts this document commits you to' },
  { id: 'protect', label: 'Check the terms', hint: 'Renewal, cancellation, and penalties' },
  { id: 'forms', label: 'Work through a form', hint: 'Fields and anything still missing' },
  { id: 'decision', label: 'Compare options', hint: 'Confirmed terms side by side' },
];

type ContextualToolLauncherProps = {
  documentId: string;
  cardStableKey?: string;
  include: FeatureKey[];
};

export function ContextualToolLauncher({ documentId, cardStableKey, include }: ContextualToolLauncherProps) {
  const entitlements = readEntitlementFixture('pro');
  const params = { documentId, cardId: cardStableKey ?? '' };
  const visible = include.flatMap((id) => {
    const tool = tools.find((item) => item.id === id);
    if (!tool || !isFeatureEnabled(entitlements, tool.id)) {
      return [];
    }
    return [tool];
  });

  if (visible.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {visible.map((tool) => (
        <Button
          key={tool.id}
          label={tool.label}
          variant="secondary"
          accessibilityHint={tool.hint}
          onPress={() => {
            router.push({ pathname: routes[tool.id], params });
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
});
