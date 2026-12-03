import { type Href, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { intentionQuestion, routeForAction } from '@/intent/catalog';
import { textBlobFromCards } from '@/intent/infer';
import { layoutContextualActions, type RankedContextualAction } from '@/intent/layoutActions';
import type { ResolvedIntentActions } from '@/intent/resolve';
import type { IntentActionSpec } from '@/intent/types';
import type { DeckCard } from '@/swipe/types';
import { spacing } from '@/theme';

type ContextualActionsBlockProps = {
  documentId: string | null;
  resolved: ResolvedIntentActions;
  cards: DeckCard[];
  extraText?: string;
  phase?: 'reading' | 'complete';
  onDeckHint?: (actionId: IntentActionSpec['id']) => void;
  showJourneyOverview?: boolean;
};

export function ContextualActionsBlock({
  documentId,
  resolved,
  cards,
  extraText,
  phase = 'complete',
  onDeckHint,
  showJourneyOverview = true,
}: ContextualActionsBlockProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const blob = useMemo(
    () => [extraText ?? '', textBlobFromCards(cards)].filter(Boolean).join('\n'),
    [cards, extraText],
  );

  const layout = useMemo(
    () =>
      layoutContextualActions({
        forUser: resolved.forUser,
        suggested: resolved.suggested,
        userIntention: resolved.userIntention,
        blob,
        phase,
      }),
    [blob, phase, resolved],
  );

  return (
    <View style={styles.wrap}>
      {showJourneyOverview && resolved.userIntention && documentId ? (
        <JourneyOverview userIntention={resolved.userIntention} documentId={documentId} />
      ) : null}

      {resolved.userIntention && resolved.forUser.length === 0 && layout.primary?.source === 'suggested' ? (
        <AppText variant="caption" color="muted">
          For your intention ({intentionQuestion(resolved.userIntention)}), the wording here does not point to a
          specific tool yet.
        </AppText>
      ) : null}

      {layout.showNoneNeeded ? (
        <AppText color="muted">
          Nothing on these points calls for a specific next step. You can close this when you are done.
        </AppText>
      ) : null}

      {layout.primary ? (
        <View style={styles.actionBlock}>
          <AppText variant="label">{layout.primary.timeSensitive ? 'Suggested next step' : 'A good place to start'}</AppText>
          {layout.primary.timeSensitive ? (
            <AppText variant="caption" color="warning">
              Time-sensitive — this is a suggestion, not an instruction.
            </AppText>
          ) : (
            <AppText variant="caption" color="muted">
              Optional — only if it fits your situation.
            </AppText>
          )}
          <ActionRow action={layout.primary} documentId={documentId} onDeckHint={onDeckHint} variant="primary" />
          <SourceLine action={layout.primary} userIntention={resolved.userIntention} />
        </View>
      ) : null}

      {layout.secondary.length > 0 ? (
        <View style={styles.actionBlock}>
          <AppText variant="label">Also worth considering</AppText>
          {layout.secondary.map((action) => (
            <View key={`${action.source}-${action.id}`} style={styles.secondaryRow}>
              <ActionRow action={action} documentId={documentId} onDeckHint={onDeckHint} variant="secondary" />
              <RelevanceHint action={action} />
            </View>
          ))}
        </View>
      ) : null}

      {layout.more.length > 0 ? (
        <>
          <Button
            label={moreOpen ? 'Fewer options' : `More options (${layout.more.length})`}
            variant="ghost"
            onPress={() => setMoreOpen((open) => !open)}
          />
          {moreOpen
            ? layout.more.map((action) => (
                <View key={`more-${action.source}-${action.id}`} style={styles.secondaryRow}>
                  <ActionRow action={action} documentId={documentId} onDeckHint={onDeckHint} variant="ghost" />
                  <RelevanceHint action={action} />
                </View>
              ))
            : null}
        </>
      ) : null}
    </View>
  );
}

function SourceLine({
  action,
  userIntention,
}: {
  action: RankedContextualAction;
  userIntention: ResolvedIntentActions['userIntention'];
}) {
  if (action.source === 'user' && userIntention) {
    return (
      <AppText variant="caption" color="muted">
        Matches your intention: {intentionQuestion(userIntention)}
      </AppText>
    );
  }
  if (action.source === 'suggested') {
    return (
      <AppText variant="caption" color="muted">
        Suggested from this document&apos;s wording — not from your chosen intention.
      </AppText>
    );
  }
  return null;
}

function RelevanceHint({ action }: { action: RankedContextualAction }) {
  return (
    <AppText variant="caption" color="muted">
      {action.hint}
      {action.timeSensitive ? ' · Time-sensitive' : ''}
    </AppText>
  );
}

function JourneyOverview({
  userIntention,
  documentId,
}: {
  userIntention: NonNullable<ResolvedIntentActions['userIntention']>;
  documentId: string;
}) {
  const labels: Partial<Record<typeof userIntention, string>> = {
    exit: 'Exit options overview',
    worth: 'Worth the effort overview',
    unstuck: "I'm stuck — focused help",
  };
  const label = labels[userIntention];
  if (!label) {
    return null;
  }
  return (
    <Button
      label={label}
      variant="secondary"
      accessibilityHint="Opens a focused summary built from tools already on this device"
      onPress={() => {
        router.push(`/journeys/${userIntention}?documentId=${encodeURIComponent(documentId)}` as Href);
      }}
    />
  );
}

function ActionRow({
  action,
  documentId,
  onDeckHint,
  variant,
}: {
  action: RankedContextualAction;
  documentId: string | null;
  onDeckHint?: (actionId: IntentActionSpec['id']) => void;
  variant: 'primary' | 'secondary' | 'ghost';
}) {
  if (action.kind === 'deck') {
    return (
      <Button
        label={action.label}
        variant={variant === 'primary' ? 'primary' : variant}
        accessibilityHint={action.hint}
        onPress={() => {
          onDeckHint?.(action.id);
        }}
      />
    );
  }

  const pathname = routeForAction(action, documentId);
  if (!pathname) {
    return null;
  }

  const params: Record<string, string> = {};
  if (documentId && action.kind === 'contextual-tool') {
    params.documentId = documentId;
    params.cardId = '';
  }
  if (documentId && action.id === 'crosscheck') {
    params.focus = documentId;
  }
  if (action.id === 'reminder' && documentId) {
    params.focus = documentId;
  }

  return (
    <Button
      label={action.label}
      variant={variant}
      accessibilityHint={action.hint}
      onPress={() => {
        router.push({ pathname, params: Object.keys(params).length ? params : undefined } as Href);
      }}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.lg,
  },
  actionBlock: {
    gap: spacing.sm,
  },
  secondaryRow: {
    gap: spacing.xs,
  },
});