import * as Linking from 'expo-linking';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { readVerifyTransport } from '@/verify/apiTransport';
import { readVerifyGate, verifyReady } from '@/verify/gate';
import { redactQuery } from '@/verify/redactQuery';
import { requestVerification } from '@/verify/requestVerification';
import { safePublicHttpsUrl } from '@/verify/safeLink';
import type { VerificationResult, VerifyTransport } from '@/verify/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';

type VerifySectionProps = {
  transport?: VerifyTransport;
};

export function VerifySection({ transport }: VerifySectionProps) {
  const { colors } = useTheme();
  const gate = readVerifyGate();
  const open = verifyReady(gate);
  const activeTransport = transport ?? (open ? readVerifyTransport() : undefined);
  const [claim, setClaim] = useState('');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const requestId = useRef(0);
  const preview = redactQuery(claim);

  const run = (nextClaim: string) => {
    const id = requestId.current + 1;
    requestId.current = id;
    setBusy(true);
    void requestVerification({ claim: nextClaim, consent: true }, { gate, transport: activeTransport })
      .then((next) => {
        if (requestId.current === id) {
          setResult(next);
        }
      })
      .finally(() => {
        if (requestId.current === id) {
          setBusy(false);
        }
      });
  };

  return (
    <Card title="Verify an external claim">
      <AppText color="muted">
        Check a public claim against sources the server retrieves. Your records stay on this device. Pages are treated as
        untrusted data, and instructions found on a page are not followed.
      </AppText>
      <AppText variant="caption" color="muted">
        {open
          ? 'Verification is available for this build.'
          : 'Verify stays off until the retrieval provider, security checks, and evidence quality are validated.'}
      </AppText>
      <TextInput
        value={claim}
        onChangeText={(value) => {
          requestId.current += 1;
          setBusy(false);
          setClaim(value);
          setResult(null);
        }}
        placeholder="Public claim, such as a published rate"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Claim to verify"
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
      <AppText color={preview.ok ? 'text' : 'warning'}>
        {preview.ok
          ? open
            ? `Terms that will be sent: ${preview.claim}`
            : `Terms prepared on this device: ${preview.claim}. Nothing is sent while Verify is off.`
          : preview.reason}
      </AppText>
      <Button
        label={busy ? 'Checking…' : open ? 'Send only these terms' : 'Check this claim'}
        disabled={!preview.ok || busy}
        accessibilityHint={
          open
            ? 'Confirms consent and sends only the terms shown above'
            : 'Shows the verification state. Does not send the terms while Verify is off.'
        }
        onPress={() => {
          if (preview.ok) {
            run(preview.claim);
          }
        }}
      />
      {result ? (
        <VerificationResultView
          result={result}
          onRetry={() => {
            if (preview.ok) {
              run(preview.claim);
            }
          }}
        />
      ) : null}
    </Card>
  );
}

function VerificationResultView({ result, onRetry }: { result: VerificationResult; onRetry: () => void }) {
  const { colors } = useTheme();
  const tone = result.status === 'supported' ? 'text' : 'warning';
  return (
    <View style={styles.result} accessibilityRole="summary" accessibilityLiveRegion="polite">
      <AppText variant="label" color={tone}>
        {result.statusLabel}
      </AppText>
      <AppText>{result.uncertainty}</AppText>
      <AppText variant="caption" color="muted">
        {result.retrievedAt ? `Retrieved ${result.retrievedAt}` : 'No retrieval date, because nothing was retrieved.'}
      </AppText>
      {result.sources.map((source, index) => (
        <View
          key={`${source.url}:${source.stance}:${index}`}
          style={[styles.source, { backgroundColor: colors.neutralSurface }]}>
          {safePublicHttpsUrl(source.url) ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${source.title}. ${source.url}`}
              accessibilityHint="Opens this source in the browser"
              style={styles.link}
              onPress={() => {
                void Linking.openURL(source.url);
              }}>
              <AppText color="primary">{source.title}</AppText>
              <AppText variant="caption" color="primary">
                {source.url}
              </AppText>
            </Pressable>
          ) : (
            <AppText color="warning">This source link was withheld.</AppText>
          )}
          <AppText variant="caption" color="muted">
            Published {source.publishedAt ?? 'not stated'} · Updated {source.updatedAt ?? 'not stated'} · Retrieved{' '}
            {source.retrievedAt ?? 'not stated'}
            {source.outdated ? ' · Outside the evidence window' : ''}
          </AppText>
          {source.evidence ? <AppText>{source.evidence}</AppText> : null}
          {!source.evidence ? (
            <AppText color="muted">No supporting excerpt from this source.</AppText>
          ) : null}
          {source.note ? (
            <AppText variant="caption" color="muted">
              {source.note}
            </AppText>
          ) : null}
        </View>
      ))}
      {result.retryable ? (
        <Button label="Try again" variant="secondary" accessibilityHint="Runs the same check again" onPress={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 16,
  },
  result: {
    gap: spacing.sm,
  },
  source: {
    gap: spacing.xs,
    borderRadius: radius.button,
    padding: spacing.md,
  },
  link: {
    minHeight: spacing.touchTarget,
    justifyContent: 'center',
  },
});
