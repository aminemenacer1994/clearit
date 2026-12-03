import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { spacing, useTheme } from '@/theme';

type CameraStepProps = {
  onCaptured: (uri: string) => void;
  onCancel: () => void;
  onDenied: () => void;
};

export function CameraStep({ onCaptured, onCancel, onDenied }: CameraStepProps) {
  const { colors } = useTheme();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const takePhoto = async () => {
    if (!cameraRef.current || !ready) {
      return;
    }
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        exif: false,
        skipProcessing: false,
      });
      if (!photo?.uri) {
        setFailed(true);
        return;
      }
      onCaptured(photo.uri);
    } catch {
      setFailed(true);
    }
  };

  if (!permission) {
    return (
      <SafeAreaView style={[styles.fill, styles.centered, { backgroundColor: colors.background }]}>
        <AppText color="muted">Checking the camera…</AppText>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.fill, styles.centered, { backgroundColor: colors.background }]}>
        <AppText variant="title" style={styles.center}>
          Camera access is off
        </AppText>
        <AppText color="muted" style={styles.center}>
          ClearIt asks only when you take a photo. You can paste text or choose a file instead.
        </AppText>
        <Button
          label={permission.canAskAgain ? 'Allow camera' : 'Back'}
          onPress={() => {
            if (!permission.canAskAgain) {
              onDenied();
              return;
            }
            void requestPermission().then((result) => {
              if (!result.granted) {
                onDenied();
              }
            });
          }}
        />
        <Button label="Cancel" variant="ghost" onPress={onCancel} />
      </SafeAreaView>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <CameraView
        ref={cameraRef}
        style={styles.fill}
        facing="back"
        mode="picture"
        onCameraReady={() => {
          setReady(true);
        }}
      />
      <SafeAreaView edges={['bottom']} style={styles.controls}>
        {failed ? (
          <AppText color="error" style={styles.center}>
            The photo was not saved. Try again.
          </AppText>
        ) : null}
        <Button
          label="Take photo"
          disabled={!ready}
          accessibilityHint="Captures a photo and reads it on this device"
          onPress={() => {
            void takePhoto();
          }}
        />
        <Button label="Cancel" variant="ghost" onPress={onCancel} />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    paddingHorizontal: spacing.screen,
    gap: spacing.lg,
  },
  controls: {
    gap: spacing.sm,
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  center: {
    textAlign: 'center',
  },
});
