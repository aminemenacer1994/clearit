import { router } from 'expo-router';
import { ChevronLeft, Inbox, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Header,
  IconButton,
  ListItem,
  Screen,
  Sheet,
} from '@/components/ui';
import { AppText } from '@/components/ui/Text';
import { previewEmpty, previewError, previewList, type PreviewTone } from '@/fixtures/preview';
import { palette, radius, spacing, textScaling, useTheme } from '@/theme';

const tones: Record<PreviewTone, string> = {
  sage: palette.lightSage,
  frosted: palette.frostedGreen,
  warning: palette.warningSurface,
};

const swatches = [
  ['Deep forest', palette.deepForest],
  ['Primary', palette.primary],
  ['Emerald', palette.emerald],
  ['Eucalyptus', palette.eucalyptus],
  ['Soft mint', palette.softMint],
  ['Pale sage', palette.paleSage],
  ['Light sage', palette.lightSage],
  ['Frosted green', palette.frostedGreen],
  ['Mist', palette.mist],
  ['Background', palette.background],
  ['Surface', palette.surface],
  ['Neutral surface', palette.neutralSurface],
  ['Text', palette.text],
  ['Muted', palette.muted],
  ['Border', palette.border],
  ['Warning surface', palette.warningSurface],
  ['Warning', palette.warning],
  ['Error surface', palette.errorSurface],
  ['Error', palette.error],
  ['Info surface', palette.infoSurface],
  ['Info', palette.info],
  ['Dark background', palette.darkBackground],
  ['Dark surface', palette.darkSurface],
  ['Dark elevated', palette.darkElevatedSurface],
  ['Dark accent surface', palette.darkAccentSurface],
  ['Dark text', palette.darkText],
  ['Dark muted', palette.darkMuted],
  ['Dark accent', palette.darkAccent],
  ['Dark border', palette.darkBorder],
] as const;

export function PreviewScreen() {
  const { colors } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [note, setNote] = useState('');

  return (
    <Screen
      scroll
      header={
        <Header
          title="Components"
          subtitle="Development preview"
          leading={
            <IconButton
              icon={ChevronLeft}
              accessibilityLabel="Back"
              onPress={() => {
                router.back();
              }}
            />
          }
        />
      }>
      <AppText variant="bodyLarge" color="muted">
        Sample interface only. No records are stored or sent.
      </AppText>

      <View style={styles.section}>
        <AppText variant="label">Buttons</AppText>
        <Button label="Primary action" onPress={() => undefined} />
        <Button label="Secondary action" variant="secondary" onPress={() => undefined} />
        <Button label="Quiet action" variant="ghost" onPress={() => undefined} />
        <Button label="Unavailable" disabled onPress={() => undefined} />
      </View>

      <View style={styles.section}>
        <AppText variant="label">Icon buttons</AppText>
        <View style={styles.row}>
          <IconButton icon={Inbox} accessibilityLabel="Sample inbox" onPress={() => undefined} />
          <IconButton
            icon={TriangleAlert}
            accessibilityLabel="Sample warning"
            onPress={() => undefined}
          />
        </View>
      </View>

      <Card title="A quiet card">
        <AppText color="muted">
          Cards use a 24 point radius, a 20 point inset, and the surface colour.
        </AppText>
      </Card>

      <View style={styles.section}>
        <AppText variant="label">List</AppText>
        {previewList.map((item) => (
          <ListItem
            key={item.id}
            title={item.title}
            subtitle={item.subtitle}
            onPress={() => undefined}
            leading={<View style={[styles.tone, { backgroundColor: tones[item.tone] }]} />}
          />
        ))}
      </View>

      <EmptyState
        title={previewEmpty.title}
        message={previewEmpty.message}
        icon={<Inbox color={colors.muted} size={28} strokeWidth={2} />}
      />

      <ErrorState
        title={previewError.title}
        message={previewError.message}
        action={<Button label="Try the sample again" onPress={() => undefined} />}
      />

      <View style={styles.section}>
        <AppText variant="label">Keyboard</AppText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Type to check the keyboard"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Keyboard sample"
          maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        />
      </View>

      <Button
        label="Open sheet"
        accessibilityHint="Opens a sample bottom sheet"
        onPress={() => {
          setSheetOpen(true);
        }}
      />

      <View style={styles.section}>
        <AppText variant="label">Palette</AppText>
        {swatches.map(([name, color]) => (
          <View key={name} style={styles.swatchRow}>
            <View style={[styles.swatch, { backgroundColor: color, borderColor: colors.border }]} />
            <AppText>{name}</AppText>
          </View>
        ))}
      </View>

      <Sheet
        visible={sheetOpen}
        title="Sample sheet"
        onClose={() => {
          setSheetOpen(false);
        }}>
        <AppText color="muted">Drag the handle down, or tap outside, to close.</AppText>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Notes stay on this device"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Sheet note"
          maxFontSizeMultiplier={textScaling.maxFontSizeMultiplier}
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
        />
        <Button
          label="Close"
          variant="secondary"
          onPress={() => {
            setSheetOpen(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tone: {
    width: spacing.lg,
    height: spacing.lg,
    borderRadius: spacing.xs,
  },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: spacing.lg,
    fontSize: 16,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: spacing.touchTarget,
  },
  swatch: {
    width: spacing.touchTarget,
    height: spacing.touchTarget,
    borderRadius: radius.button,
    borderWidth: 1,
  },
});
