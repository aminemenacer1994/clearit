import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, ErrorRecoveryActions, ErrorState, Header, HeaderBackButton, IconButton, Screen, Sheet } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { answerSourceQuestion, buildAskQuestions } from '@/contextual/ask';
import { EvidencePanel } from '@/features/contextual/EvidencePanel';
import { useToolContext } from '@/features/contextual/useToolContext';
import { isFeatureEnabled, readEntitlementFixture } from '@/entitlements/fixtures';
import { radius, spacing, textScaling, useTheme } from '@/theme';

export function AskToolScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ documentId: string; cardId?: string }>();
  const documentId = params.documentId ?? '';
  const cardId = params.cardId?.trim() || undefined;
  const boot = useToolContext(documentId, cardId);
  const entitlements = readEntitlementFixture('pro');
  const [followUp, setFollowUp] = useState('');
  const [answerText, setAnswerText] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [activeEvidence, setActiveEvidence] = useState<{ label: string; excerpt: string }[]>([]);

  const questions = useMemo(() => {
    if (boot.status !== 'ready') {
      return [];
    }
    return buildAskQuestions(boot.context);
  }, [boot]);

  if (boot.status === 'loading') {
    return (
      <Screen
        header={
          <Header
            title="Ask"
            subtitle="Preparing questions…"
            leading={<HeaderBackButton accessibilityLabel="Back" />}
          />
        }>
        <AppText color="muted">Loading record context…</AppText>
      </Screen>
    );
  }

  if (boot.status === 'error') {
    return (
      <Screen header={<Header title="Ask" leading={<HeaderBackButton accessibilityLabel="Back" />} />}>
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
          title="Ask"
          subtitle={boot.context.title}
          leading={
            <IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />
          }
        />
      }>
      <AppText color="muted">Suggested questions from gaps and obligations in this record only.</AppText>

      {questions.map((question) => (
        <Card key={question.id} title={question.prompt}>
          <AppText color="muted">{question.reason}</AppText>
          {question.uncertain ? (
            <AppText variant="caption" color="warning">
              Uncertainty flagged — confirm before you rely on this.
            </AppText>
          ) : null}
          <Button
            label="Show evidence"
            variant="ghost"
            onPress={() => {
              setActiveEvidence(question.evidence);
              setEvidenceOpen(true);
            }}
          />
        </Card>
      ))}

      <View style={styles.followUp}>
        <AppText variant="label">Follow-up (source-grounded)</AppText>
        <TextInput
          value={followUp}
          onChangeText={setFollowUp}
          placeholder="Ask about a term in this document"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Follow-up question"
          maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
          style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />
        <Button
          label="Search this record"
          disabled={!isFeatureEnabled(entitlements, 'ask.followup')}
          onPress={() => {
            const answer = answerSourceQuestion(boot.context, followUp);
            if (answer.kind === 'not-found') {
              setAnswerText(answer.text);
              setActiveEvidence([]);
              return;
            }
            setAnswerText(answer.text);
            setActiveEvidence(answer.evidence);
          }}
        />
        {answerText ? (
          <AppText color={answerText === 'not found in the document' ? 'warning' : 'text'}>{answerText}</AppText>
        ) : null}
      </View>

      <Sheet visible={evidenceOpen} title="Evidence" onClose={() => setEvidenceOpen(false)}>
        <EvidencePanel items={activeEvidence.map((item, index) => ({ id: `ev-${index}`, ...item }))} />
        <Button label="Close" variant="secondary" onPress={() => setEvidenceOpen(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  followUp: {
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