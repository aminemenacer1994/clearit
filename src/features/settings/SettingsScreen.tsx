import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Share, StyleSheet, TextInput, View } from 'react-native';

import { deleteStoredAdvice, listStoredAdvice } from '@/advice/persistence';
import { signInWithEmail, signOut } from '@/auth/loginApi';
import { readApiBaseUrl, readApiSessionToken } from '@/auth/session';
import { deleteCaptureTemp } from '@/capture/privateFiles';
import { Button, Header, IconButton, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { requestExplanation } from '@/explanation/client';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import {
  readExplanationDetail,
  writeExplanationDetail,
  type ExplanationDetail,
} from '@/preferences/explanationDetail';
import { SUPPORTED_LOCALES, type ContentLocale } from '@/preferences/locale';
import { isUserFacingSubscriptionPromptEnabled } from '@/config/release';
import { CONTRADICTORY_CONTRACT_DOC, EQUAL_OPTIONS_DOC, FORM_DOC, SUBSCRIPTION_DOC } from '@/fixtures/contextualDocuments';
import { radius, spacing, textScaling, useTheme } from '@/theme';

const localeNames: Record<ContentLocale, string> = {
  en: 'English',
  ar: 'العربية',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
};

export function SettingsScreen() {
  const { colors, locale, setLocale } = useTheme();
  const [signedIn, setSignedIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [explanationDetail, setExplanationDetail] = useState<ExplanationDetail>('simple');
  const apiUrl = readApiBaseUrl();

  useEffect(() => {
    let cancelled = false;
    Promise.all([readApiSessionToken(), readExplanationDetail()]).then(([token, detail]) => {
      if (!cancelled) {
        setSignedIn(!!token);
        setExplanationDetail(detail);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Screen
      scroll
      header={
        <Header
          title="Settings"
          leading={<IconButton icon={ChevronLeft} accessibilityLabel="Back" onPress={() => router.back()} />}
        />
      }>
      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Privacy
        </AppText>
        <AppText color="muted">Documents stay on this device. An account is optional.</AppText>
        {apiUrl ? (
          signedIn ? (
            <>
              <AppText color="muted">Signed in on this device.</AppText>
              <Button
                label="Sign out"
                variant="secondary"
                onPress={() => {
                  void signOut().then(() => {
                    setSignedIn(false);
                    setMessage('Signed out on this device.');
                  });
                }}
              />
            </>
          ) : (
            <>
              <Field label="Email" value={email} onChangeText={setEmail} colors={colors} />
              <Field label="Password" value={password} onChangeText={setPassword} colors={colors} secure />
              <Button
                label="Sign in"
                onPress={() => {
                  void signInWithEmail(email, password).then((result) => {
                    if (result.status === 'ok') {
                      setSignedIn(true);
                      setPassword('');
                      setMessage('Signed in on this device.');
                      return;
                    }
                    setMessage(result.message);
                  });
                }}
              />
            </>
          )
        ) : (
          <AppText color="muted">Sign-in is not set up on this install. You can still capture and read documents.</AppText>
        )}
        {apiUrl ? (
          <Button
            label="Check connection"
            variant="ghost"
            onPress={() => {
              void requestExplanation({
                title: 'Settings probe',
                text: 'Synthetic probe text for connectivity only.',
                synthetic: true,
                locale,
                detail: explanationDetail,
              }).then((result) => {
                setMessage(result.status === 'ok' ? 'The connection accepted a test.' : result.message);
              });
            }}
          />
        ) : null}
      </SettingsGroup>

      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Explanations
        </AppText>
        <AppText color="muted">
          Optional. Only applies when a connection prepares wording for you. Reading on this device stays in the
          document’s own words.
        </AppText>
        <Button
          label="Standard"
          variant={explanationDetail === 'detailed' ? 'primary' : 'secondary'}
          accessibilityState={{ selected: explanationDetail === 'detailed' }}
          accessibilityHint="Uses fuller wording when a connected explanation is available"
          onPress={() => {
            void writeExplanationDetail('detailed').then(() => {
              setExplanationDetail('detailed');
            });
          }}
        />
        <Button
          label="Simpler"
          variant={explanationDetail === 'simple' ? 'primary' : 'secondary'}
          accessibilityState={{ selected: explanationDetail === 'simple' }}
          accessibilityHint="Uses shorter wording when a connected explanation is available"
          onPress={() => {
            void writeExplanationDetail('simple').then(() => {
              setExplanationDetail('simple');
            });
          }}
        />
        {SUPPORTED_LOCALES.map((item) => (
          <Button
            key={item}
            label={localeNames[item]}
            variant={locale === item ? 'primary' : 'secondary'}
            accessibilityState={{ selected: locale === item }}
            onPress={() => {
              void setLocale(item);
            }}
          />
        ))}
        <AppText variant="caption" color="muted">
          Language applies when a connection is used.
        </AppText>
      </SettingsGroup>

      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Appearance
        </AppText>
        <AppText color="muted">Light and dark follow your device. Arabic uses a right-to-left layout.</AppText>
      </SettingsGroup>

      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Notifications
        </AppText>
        <AppText color="muted">Reminders appear in Daily Clear. This install does not send alerts.</AppText>
      </SettingsGroup>

      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Getting started
        </AppText>
        <AppText color="muted">Replay the interactive example without resetting your documents.</AppText>
        <Button
          label="Replay demonstration"
          variant="secondary"
          accessibilityHint="Opens the swipe example from onboarding"
          onPress={() => {
            router.push({ pathname: '/deck', params: { onboarding: 'replay' } });
          }}
        />
      </SettingsGroup>

      {isUserFacingSubscriptionPromptEnabled() ? (
        <SettingsGroup>
          <AppText variant="sectionTitle" accessibilityRole="header">
            Subscription
          </AppText>
          <AppText color="muted">There is nothing to pay from this screen.</AppText>
        </SettingsGroup>
      ) : null}

      <SettingsGroup>
        <AppText variant="sectionTitle" accessibilityRole="header">
          Your documents
        </AppText>
        <AppText color="muted">Export or delete what is stored on this device.</AppText>
        <Button
          label="Export"
          variant="secondary"
          accessibilityHint="Shares a copy of documents stored on this device"
          onPress={() => {
            Alert.alert('Export your documents?', 'The share sheet can send document text to another app.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Continue',
                onPress: () => {
                  setMessage('');
                  void openKnowledgeEngine()
                    .then(async (opened) => {
                      try {
                        const data = await opened.knowledge.exportPersonalData();
                        const advice = await listStoredAdvice();
                        await Share.share({ message: JSON.stringify({ ...data, advice }) });
                        await opened.analytics.record('export_completed');
                      } finally {
                        await opened.close();
                      }
                    })
                    .catch(() => {
                      setMessage('Export did not finish. Nothing on this device was changed.');
                    });
                },
              },
            ]);
          }}
        />
        <Button
          label="Delete documents on this device"
          variant="ghost"
          accessibilityHint="Asks for confirmation, then deletes documents stored on this device"
          onPress={() => {
            Alert.alert(
              'Delete documents on this device?',
              'This removes saved documents and temporary files on this device. It does not close an account on a server.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    setMessage('');
                    void openKnowledgeEngine()
                      .then(async (opened) => {
                        try {
                          await opened.knowledge.deleteAllPersonalData();
                          await deleteStoredAdvice();
                          deleteCaptureTemp();
                          await opened.analytics.record('deletion_completed');
                          setMessage('Documents on this device were deleted.');
                        } finally {
                          await opened.close();
                        }
                      })
                      .catch(() => {
                        setMessage('Deletion did not finish. Check the library before trying again.');
                      });
                  },
                },
              ],
            );
          }}
        />
      </SettingsGroup>
      {__DEV__ ? (
        <SettingsGroup>
          <AppText variant="sectionTitle" accessibilityRole="header">
            Development
          </AppText>
          <Button label="Component preview" variant="secondary" onPress={() => router.push('/preview')} />
          <Button
            label="Try cost"
            variant="secondary"
            onPress={() => router.push({ pathname: '/tools/truecost', params: { documentId: SUBSCRIPTION_DOC.id } })}
          />
          <Button
            label="Try terms"
            variant="secondary"
            onPress={() => router.push({ pathname: '/tools/protect', params: { documentId: CONTRADICTORY_CONTRACT_DOC.id } })}
          />
          <Button
            label="Try a form"
            variant="secondary"
            onPress={() => router.push({ pathname: '/tools/forms', params: { documentId: FORM_DOC.id } })}
          />
          <Button
            label="Try a comparison"
            variant="secondary"
            onPress={() => router.push({ pathname: '/tools/decision', params: { documentId: EQUAL_OPTIONS_DOC.id } })}
          />
          <Button
            label="Try two documents"
            variant="secondary"
            onPress={() => router.push({ pathname: '/tools/crosscheck', params: { preset: 'quote-invoice' } })}
          />
        </SettingsGroup>
      ) : null}
      {message ? (
        <AppText color="muted" accessibilityLiveRegion="polite">
          {message}
        </AppText>
      ) : null}
    </Screen>
  );
}

function SettingsGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.group,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}>
      {children}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  colors,
  secure,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  colors: { text: string; border: string; surface: string; muted: string };
  secure?: boolean;
}) {
  return (
    <View style={styles.field}>
      <AppText variant="caption" color="muted">
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.muted}
        secureTextEntry={secure}
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
        style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    padding: spacing.lg,
  },
  field: {
    gap: spacing.xs,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
});
