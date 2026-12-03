import { Camera } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { consumeAndroidShare, hasPendingAndroidShare } from '@/capture/androidShare';
import {
  buildCaptureDraft,
  progressLabel,
  warningMessage,
  type CaptureDraft,
  type CaptureProgress,
} from '@/capture/buildCaptureDraft';
import { recognizeOnDevice } from '@/capture/deviceOcr';
import { deleteCaptureTemp, deleteUri, prepareImageFile, readLocalBytes, writeTempBytes } from '@/capture/privateFiles';
import { CaptureError, isCaptureError, type CaptureIssueCode, type CaptureSource } from '@/capture/types';
import { Button, EmptyState, ErrorRecoveryActions, ErrorState, Header, IconButton, LoadingState, MainTabs, Screen } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { cardSeedsFromText, processImportedDocument } from '@/knowledge/documentDeck';
import { openKnowledgeEngine } from '@/knowledge/openKnowledgeEngine';
import type { PersonalKnowledge } from '@/knowledge/PersonalKnowledge';
import { KnowledgeError, type EncryptionReport } from '@/knowledge/types';
import { radius, spacing, textScaling, useTheme } from '@/theme';
import { CameraStep } from '@/features/capture/CameraStep';
import { DocumentReviewSummary } from '@/features/intent/DocumentReviewSummary';
import { UserIntentionPicker } from '@/features/intent/UserIntentionPicker';
import { captureFramingForIntention } from '@/intent/catalog';
import { inferSuggestedIntentions } from '@/intent/infer';
import { resolveIntentActions } from '@/intent/resolve';
import { parseUserIntentionId } from '@/intent/parse';
import { writeDocumentIntention, writeSessionIntention } from '@/intent/persistence';
import type { UserIntentionId } from '@/intent/types';

type Phase = 'choose' | 'situation' | 'camera' | 'paste' | 'working' | 'review' | 'saved' | 'duplicate' | 'error';

type FileJob = {
  source: Exclude<CaptureSource, 'paste'>;
  filename: string;
  mime: string | null;
  bytes: Uint8Array;
  localUri: string;
};

const ISSUE_TITLE: Record<CaptureIssueCode, string> = {
  'permission-denied': 'Permission needed',
  cancelled: 'Cancelled',
  unreadable: 'Unreadable file',
  'password-protected': 'Password-protected PDF',
  'unsupported-type': 'Unsupported file',
  'too-large': 'File is too large',
  'consent-required': 'Stays on this device',
};

export function CaptureScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ intake?: string; intent?: string; situation?: string }>();
  const intentFraming = captureFramingForIntention(params.intent);
  const routeIntention = parseUserIntentionId(params.intent);
  const [phase, setPhase] = useState<Phase>(() => (params.situation === '1' ? 'situation' : 'choose'));
  const [captureIntention, setCaptureIntention] = useState<UserIntentionId | null>(routeIntention);
  const [savedIntention, setSavedIntention] = useState<UserIntentionId | null>(null);
  const [situationText, setSituationText] = useState('');
  const [progress, setProgress] = useState<CaptureProgress>({ stage: 'validating' });
  const [draft, setDraft] = useState<CaptureDraft | null>(null);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [paste, setPaste] = useState('');
  const [issue, setIssue] = useState<CaptureError | null>(null);
  const [rotation, setRotation] = useState(0);
  const [job, setJob] = useState<FileJob | null>(null);
  const [knowledge, setKnowledge] = useState<PersonalKnowledge | null>(null);
  const [storageBoot, setStorageBoot] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [encryption, setEncryption] = useState<EncryptionReport | null>(null);
  const [saveNote, setSaveNote] = useState('');
  const [savedDocumentId, setSavedDocumentId] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const ownedUris = useRef<string[]>([]);
  const shareBusy = useRef(false);

  useEffect(() => {
    if (routeIntention) {
      void writeSessionIntention(routeIntention);
    }
  }, [routeIntention]);

  useEffect(() => {
    let cancelled = false;
    let opened: { close: () => Promise<void> } | null = null;
    deleteCaptureTemp();
    openKnowledgeEngine()
      .then((engine) => {
        opened = engine;
        if (cancelled) {
          void engine.close();
          return;
        }
        setKnowledge(engine.knowledge);
        setEncryption(engine.encryption);
        setStorageBoot('ready');
      })
      .catch(() => {
        if (!cancelled) {
          setKnowledge(null);
          setStorageBoot('unavailable');
        }
      });
    return () => {
      cancelled = true;
      void opened?.close();
      for (const uri of ownedUris.current) {
        void deleteUri(uri);
      }
      deleteCaptureTemp();
    };
  }, []);

  const fail = useCallback((error: unknown) => {
    if (isCaptureError(error) && error.code === 'cancelled') {
      setPhase('choose');
      return;
    }
    const capture = isCaptureError(error)
      ? error
      : new CaptureError('This capture could not be read.', 'unreadable');
    setIssue(capture);
    setPhase('error');
  }, []);

  const releaseOwned = useCallback(() => {
    for (const uri of ownedUris.current) {
      void deleteUri(uri);
    }
    ownedUris.current = [];
    deleteCaptureTemp();
  }, []);

  const rememberUri = (uri: string) => {
    if (!ownedUris.current.includes(uri)) {
      ownedUris.current.push(uri);
    }
  };

  const runJob = useCallback(
    async (nextJob: FileJob, nextRotation: number) => {
      setPhase('working');
      setProgress({ stage: 'validating' });
      setJob(nextJob);
      setRotation(nextRotation);
      try {
        const next = await buildCaptureDraft({ ...nextJob, rotation: nextRotation }, {
          recognize: recognizeOnDevice,
          prepareImage: prepareImageFile,
          writeTemp: writeTempBytes,
          remove: deleteUri,
          onProgress: setProgress,
        });
        if (next.imageUri) {
          rememberUri(next.imageUri);
        }
        setDraft(next);
        setTitle(next.title);
        setText(next.text);
        setConsent(false);
        setPhase('review');
      } catch (error) {
        fail(error);
      }
    },
    [fail],
  );

  const runText = useCallback(
    async (source: 'paste' | 'android-share', value: string) => {
      setPhase('working');
      setJob(null);
      try {
        const next = await buildCaptureDraft(
          { source, text: value },
          {
            recognize: recognizeOnDevice,
            prepareImage: prepareImageFile,
            writeTemp: writeTempBytes,
            remove: deleteUri,
            onProgress: setProgress,
          },
        );
        setDraft(next);
        setTitle(next.title);
        setText(next.text);
        setConsent(false);
        setPhase('review');
      } catch (error) {
        fail(error);
      }
    },
    [fail],
  );

  const intakeShare = useCallback(async () => {
    if (Platform.OS !== 'android' || shareBusy.current || !hasPendingAndroidShare()) {
      return;
    }
    shareBusy.current = true;
    try {
      const intake = await consumeAndroidShare({
        readBytes: readLocalBytes,
        ownCopy: writeTempBytes,
      });
      if (intake.type === 'empty') {
        return;
      }
      if (intake.type === 'rejected') {
        fail(new CaptureError(intake.message, intake.code));
        return;
      }
      if (intake.type === 'text') {
        await runText('android-share', intake.text);
        return;
      }
      rememberUri(intake.localUri);
      await runJob(
        {
          source: 'android-share',
          filename: intake.filename,
          mime: intake.mime,
          bytes: intake.bytes,
          localUri: intake.localUri,
        },
        0,
      );
    } finally {
      shareBusy.current = false;
    }
  }, [fail, runJob, runText]);

  useFocusEffect(
    useCallback(() => {
      void intakeShare();
    }, [intakeShare]),
  );

  useEffect(() => {
    const subscription = Linking.addEventListener('url', () => {
      void intakeShare();
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void intakeShare();
      }
    });
    return () => {
      subscription.remove();
      appState.remove();
    };
  }, [intakeShare]);

  const openCamera = async () => {
    const current = await Camera.getCameraPermissionsAsync();
    if (!current.granted) {
      const asked = await Camera.requestCameraPermissionsAsync();
      if (!asked.granted) {
        fail(
          new CaptureError(
            'Camera access is off. You can paste text or choose a file instead.',
            'permission-denied',
          ),
        );
        return;
      }
    }
    setPhase('camera');
  };

  const pickPhoto = async () => {
    try {
      if (Platform.OS === 'android') {
        const pending = await ImagePicker.getPendingResultAsync();
        if (pending && !('code' in pending) && !pending.canceled) {
          const asset = pending.assets[0];
          if (asset?.uri) {
            await ingestPickerUri('photo', asset.fileName ?? 'photo.jpg', asset.mimeType ?? null, asset.uri);
            return;
          }
        }
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsMultipleSelection: false,
        exif: false,
        base64: false,
        quality: 0.9,
        shouldDownloadFromNetwork: false,
      });
      if (picked.canceled) {
        return;
      }
      const asset = picked.assets[0];
      if (!asset?.uri) {
        return;
      }
      await ingestPickerUri('photo', asset.fileName ?? 'photo.jpg', asset.mimeType ?? null, asset.uri);
    } catch {
      fail(new CaptureError('The photo could not be opened.', 'unreadable'));
    }
  };

  const pickDocument = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'text/plain', 'text/markdown', 'text/csv'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled) {
        return;
      }
      const asset = picked.assets[0];
      if (!asset?.uri) {
        return;
      }
      await ingestPickerUri('document', asset.name, asset.mimeType ?? null, asset.uri);
    } catch {
      fail(new CaptureError('The document could not be opened.', 'unreadable'));
    }
  };

  const ingestPickerUri = async (
    source: 'photo' | 'document' | 'camera',
    filename: string,
    mime: string | null,
    uri: string,
  ) => {
    const bytes = await readLocalBytes(uri);
    const owned = await writeTempBytes(bytes, extensionOf(filename));
    rememberUri(owned);
    if (owned !== uri) {
      await deleteUri(uri);
    }
    await runJob({ source, filename, mime, bytes, localUri: owned }, 0);
  };

  const save = async () => {
    if (!draft || !knowledge || !text.trim()) {
      return;
    }
    if (encryption?.syntheticOnly) {
      setSaveNote('This install cannot store private text yet. You can still correct it here.');
      return;
    }
    try {
      const trimmed = text.trim();
      const seeds = cardSeedsFromText(trimmed);
      const stored = await knowledge.importDocument({
        title: title.trim() || draft.title,
        extractedText: trimmed,
        isSynthetic: false,
        sourceLabel: draft.sourceLabel,
        facts: seeds.flatMap((card) =>
          card.facts.map((fact) => ({
            factType: fact.factType,
            valueText: fact.valueText,
            cardStableKey: fact.cardStableKey,
          })),
        ),
      });
      if (stored.duplicate) {
        releaseOwned();
        setPhase('duplicate');
        return;
      }
      await processImportedDocument(knowledge, stored.documentId, trimmed);
      const intention = captureIntention ?? routeIntention;
      if (intention) {
        await writeSessionIntention(intention);
        await writeDocumentIntention(stored.documentId, intention);
      }
      setSavedDocumentId(stored.documentId);
      setSavedIntention(intention ?? null);
      releaseOwned();
      setPhase('saved');
    } catch (error) {
      if (error instanceof KnowledgeError && error.code === 'synthetic-only') {
        setSaveNote('This install cannot store private text yet. You can still correct it here.');
        return;
      }
      setSaveNote('The text could not be stored on this device.');
    }
  };

  const savedSummary = useMemo(() => {
    const trimmed = text.trim();
    const userIntention = savedIntention ?? captureIntention ?? routeIntention;
    const suggestedIntentions = inferSuggestedIntentions({ text: trimmed });
    return resolveIntentActions({
      userIntention,
      suggestedIntentions,
      cards: [],
      extraText: trimmed,
    });
  }, [captureIntention, routeIntention, savedIntention, text]);

  if (phase === 'camera') {
    return (
      <CameraStep
        onCancel={() => {
          setPhase('choose');
        }}
        onDenied={() => {
          fail(
            new CaptureError(
              'Camera access is off. You can paste text or choose a file instead.',
              'permission-denied',
            ),
          );
        }}
        onCaptured={(uri) => {
          void ingestPickerUri('camera', 'camera-photo.jpg', 'image/jpeg', uri);
        }}
      />
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Capture"
          subtitle="Stays on this device."
          leading={
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Back to home"
              onPress={() => {
                router.back();
              }}
            />
          }
        />
      }
      footer={phase === 'working' || phase === 'review' || phase === 'situation' ? undefined : <MainTabs />}>
      {phase === 'choose' ? (
        <View style={styles.stack}>
          {storageBoot === 'unavailable' ? (
            <AppText variant="caption" color="warning" accessibilityRole="alert">
              App storage did not open on this device. You can still photograph, choose a file, or paste text to review it
              here. Saving may not work until you return from Home and try again.
            </AppText>
          ) : null}
          {intentFraming ? (
            <AppText color="muted">{intentFraming}</AppText>
          ) : (
            <AppText color="muted">Photograph a page, choose a file, or type the text yourself.</AppText>
          )}
          {Platform.OS === 'ios' ? (
            <AppText variant="caption" color="muted">
              Sharing into ClearIt from another app is not available on iPhone yet.
            </AppText>
          ) : (
            <AppText variant="caption" color="muted">You can also share a photo, PDF, or text into ClearIt.</AppText>
          )}
          {params.intake === 'share' && Platform.OS === 'ios' ? (
            <ErrorState
              title="Sharing is not available"
              message="Paste the text into ClearIt, or choose the file yourself."
              action={<ErrorRecoveryActions showLibrary={false} showBack backLabel="Dismiss" />}
            />
          ) : null}
          <Button label="Take photo" onPress={() => void openCamera()} />
          <Button label="Choose photo" variant="secondary" onPress={() => void pickPhoto()} />
          <Button label="Choose PDF or text" variant="secondary" onPress={() => void pickDocument()} />
          <Button
            label="Paste text"
            variant="secondary"
            onPress={() => {
              setPaste('');
              setPhase('paste');
            }}
          />
          <UserIntentionPicker
            value={captureIntention}
            onChange={(next) => {
              setCaptureIntention(next);
              void writeSessionIntention(next);
            }}
          />
        </View>
      ) : null}

      {phase === 'situation' ? (
        <View style={styles.stack}>
          <AppText color="muted">
            Describe what is going on. You can add a document next, or turn this into text to review on its own.
          </AppText>
          <TextInput
            value={situationText}
            onChangeText={setSituationText}
            multiline
            placeholder="What happened, and what do you need?"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Situation description"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.editor, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <UserIntentionPicker
            value={captureIntention}
            onChange={(next) => {
              setCaptureIntention(next);
              void writeSessionIntention(next);
            }}
          />
          <Button
            label="Review as text"
            disabled={!situationText.trim()}
            onPress={() => {
              void runText('paste', situationText);
            }}
          />
          <Button label="Add a document instead" variant="secondary" onPress={() => setPhase('choose')} />
          <Button label="Back" variant="ghost" onPress={() => router.back()} />
        </View>
      ) : null}

      {phase === 'paste' ? (
        <View style={styles.stack}>
          <AppText color="muted">Paste or type the text here. ClearIt does not read your clipboard on its own.</AppText>
          <TextInput
            value={paste}
            onChangeText={setPaste}
            multiline
            placeholder="Text to keep on this device"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Text to capture"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.editor, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <Button
            label="Review text"
            disabled={!paste.trim()}
            onPress={() => {
              void runText('paste', paste);
            }}
          />
          <Button label="Back" variant="ghost" onPress={() => setPhase('choose')} />
        </View>
      ) : null}

      {phase === 'working' ? <LoadingState message={progressLabel(progress)} /> : null}

      {phase === 'review' && draft ? (
        <View style={styles.stack}>
          <UserIntentionPicker compact value={captureIntention} onChange={setCaptureIntention} />
          <AppText variant="caption" color="muted">
            {draft.sourceLabel}. Correct anything that looks wrong. This stays on this device.
          </AppText>
          {draft.imageUri ? (
            <Image
              source={{ uri: draft.imageUri }}
              accessibilityLabel="Preview of the page"
              resizeMode="contain"
              style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.border }]}
            />
          ) : null}
          {draft.warnings.map((warning) => (
            <View key={warning} style={[styles.notice, { backgroundColor: colors.warningSurface }]}>
              <AppText variant="caption" color="warning">
                {warningMessage(warning)}
              </AppText>
            </View>
          ))}
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Title"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Title"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Correct the text"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Extracted text"
            maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
            style={[styles.editor, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
          />
          {draft.canRotate && job ? (
            <Button
              label="Rotate and read again"
              variant="secondary"
              onPress={() => {
                void runJob(job, (rotation + 90) % 360);
              }}
            />
          ) : null}
          {encryption?.syntheticOnly ? (
            <AppText variant="caption" color="muted">
              This install cannot store private text yet. You can still correct it here, or try the example from Home.
            </AppText>
          ) : (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: consent }}
              accessibilityLabel="Keep this text on this device"
              onPress={() => {
                setConsent((current) => !current);
              }}
              style={styles.consent}>
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: colors.primary,
                    backgroundColor: consent ? colors.primary : 'transparent',
                  },
                ]}
              />
              <AppText style={styles.consentLabel}>Keep this text on this device</AppText>
            </Pressable>
          )}
          {saveNote ? (
            <AppText color="warning" accessibilityRole="alert">
              {saveNote}
            </AppText>
          ) : null}
          {encryption?.syntheticOnly ? null : (
            <Button
              label="Save"
              disabled={!text.trim() || !consent || !knowledge}
              onPress={() => {
                void save();
              }}
            />
          )}
          <Button label="Discard" variant="ghost" onPress={() => {
            releaseOwned();
            setPhase('choose');
          }} />
        </View>
      ) : null}

      {phase === 'saved' ? (
        <View style={styles.savedWrap}>
          <AppText variant="title">Saved on this device</AppText>
          <DocumentReviewSummary
            variant="record"
            recordReviewStatus="unreviewed"
            cards={[]}
            bookmarks={{}}
            documentId={savedDocumentId}
            resolved={savedSummary}
            extraText={text.trim()}
            footer={
              <>
                {savedDocumentId ? (
                  <Button
                    label="Read it point by point"
                    onPress={() => {
                      router.push(`/record/${savedDocumentId}`);
                    }}
                  />
                ) : null}
                <Button
                  label="Open library"
                  variant="secondary"
                  onPress={() => {
                    router.push('/library');
                  }}
                />
              </>
            }
          />
        </View>
      ) : null}

      {phase === 'duplicate' ? (
        <EmptyState
          title="Already saved"
          message="This text matches a document already on this device."
          action={
            <Button
              label="Open library"
              onPress={() => {
                router.push('/library');
              }}
            />
          }
        />
      ) : null}

      {phase === 'error' && issue ? (
        <ErrorState
          title={ISSUE_TITLE[issue.code]}
          message={issue.message}
          action={
            <Button
              label="Back"
              variant="secondary"
              onPress={() => {
                setIssue(null);
                releaseOwned();
                setPhase('choose');
              }}
            />
          }
        />
      ) : null}
    </Screen>
  );
}

function extensionOf(filename: string): string {
  const extension = filename.includes('.') ? filename.split('.').pop() : '';
  if (extension && /^[a-z0-9]{1,5}$/i.test(extension)) {
    return extension.toLowerCase();
  }
  return 'bin';
}

const styles = StyleSheet.create({
  savedWrap: {
    gap: spacing.lg,
  },
  stack: {
    gap: spacing.lg,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  preview: {
    height: 220,
    borderWidth: 1,
    borderRadius: radius.card,
  },
  consent: {
    minHeight: spacing.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: 6,
  },
  consentLabel: {
    flex: 1,
  },
  editor: {
    minHeight: 180,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  notice: {
    borderRadius: radius.button,
    padding: spacing.md,
  },
});
