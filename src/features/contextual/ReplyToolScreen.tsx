import { router, useLocalSearchParams } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Share, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { buildReplyDraft } from '@/contextual/reply';
import type { ReplyIntent, ReplyTone } from '@/contextual/types';
import { saveContextualResult } from '@/contextual/persistence';
import { EvidencePanel } from '@/features/contextual/EvidencePanel';
import { useToolContext } from '@/features/contextual/useToolContext';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { radius, spacing, textScaling, useTheme } from '@/theme';

const tones: ReplyTone[] = ['concise', 'neutral', 'firm'];
const intents: ReplyIntent[] = ['confirm', 'dispute', 'request-info', 'acknowledge'];

export function ReplyToolScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);
  const entitlements = readEntitlementFixture('pro');

  const [tone, setTone] = useState<ReplyTone>('neutral');
  const [intent, setIntent] = useState<ReplyIntent>('request-info');
  const [body, setBody] = useState('');
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const draft = useMemo(() => {
    if (boot.status !== 'ready') {
      return null;
    }
    return buildReplyDraft(boot.context, tone, intent);
  }, [boot, intent, tone]);

  const displayBody = body || draft?.body || '';

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="Reply"
            subtitle="Preparing draft…"
            leading={<HeaderBackButton accessibilityLabel="Back" />}
          />
        }>
        <AppText color="muted">Loading record context…</AppText>
      </Screen>
    );
  }

  if (boot.status === 'error') {
    return (
      <Screen header={<Header title="Reply" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
        <ErrorState
          title="Record unavailable"
          message="Open a library record or sample, then try again."
          action={<ErrorRecoveryActions showLibrary />}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Reply"
          subtitle={boot.context.title}
          leading={
            <IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />
          }
        />
      }>
      <AppText color="muted">
        Editable response grounded in your selection. Nothing is sent until you share it yourself.
      </AppText>

      <View style={styles.row}>
        {tones.map((item) => (
          <Button
            key={item}
            label={item}
            variant={tone === item ? 'primary' : 'secondary'}
            onPress={() => {
              setTone(item);
              setBody('');
            }}
          />
        ))}
      </View>
      <View style={styles.row}>
        {intents.map((item) => (
          <Button
            key={item}
            label={item}
            variant={intent === item ? 'primary' : 'secondary'}
            onPress={() => {
              setIntent(item);
              setBody('');
            }}
          />
        ))}
      </View>

      {(draft?.missing.length ?? 0) > 0 ? (
        <Card title="Missing in the document">
          {draft?.missing.map((item) => (
            <AppText key={item.id} color="warning">
              {item.label}: {item.reason}
            </AppText>
          ))}
        </Card>
      ) : null}

      <TextInput
        multiline
        value={displayBody}
        onChangeText={setBody}
        accessibilityLabel="Reply draft"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />

      <Button label="Show evidence" variant="secondary" onPress={() => setEvidenceOpen(true)} />
      <Button
        label="Copy draft"
        variant="secondary"
        onPress={() => {
          void Clipboard.setStringAsync(displayBody);
        }}
      />
      <Button
        label="Save draft on device"
        variant="secondary"
        onPress={() => {
          void saveContextualResult({
            tool: 'reply',
            documentId: boot.context.documentId,
            title: `Reply — ${boot.context.title}`,
            body: displayBody,
          }).then(() => setSavedNote('Saved on this device only.'));
        }}
      />
      <Button
        label="Share…"
        disabled={!isFeatureEnabled(entitlements, 'reply.share')}
        accessibilityHint="Opens the system share sheet; does not send automatically"
        onPress={() => {
          void Share.share({ message: displayBody });
        }}
      />
      {savedNote ? (
        <AppText variant="caption" color="muted">
          {savedNote}
        </AppText>
      ) : null}

      <Sheet visible={evidenceOpen} title="Evidence" onClose={() => setEvidenceOpen(false)}>
        <EvidencePanel items={draft?.evidence ?? []} />
        <Button label="Close" variant="secondary" onPress={() => setEvidenceOpen(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
  },
  input: {
    minHeight: 200,
    borderWidth: 1,
    borderRadius: radius.button,
    padding: spacing.lg,
    fontSize: 16,
    textAlignVertical: 'top',
  },
});