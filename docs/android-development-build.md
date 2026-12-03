# Android development build

Expo Go can take a photo, choose a picture, pick a PDF or text file, and paste text. It cannot register ClearIt's Android share target, and it does not include the on-device text recognition module.

Use a development build for those two pieces. iOS is a separate native test and is not covered by this Android build.

## What the build adds

- Camera permission only. Microphone and photo-library scanning permissions are not requested.
- An `ACTION_SEND` intent for one JPEG, PNG, WEBP, GIF, PDF, or plain-text item.
- `expo-ocr-kit`, which uses ML Kit Latin text recognition on Android. Photos are re-encoded on device first so location metadata is dropped. The recognizer handles EXIF rotation when metadata is still present.
- No network call. Shared links are refused instead of downloaded.

Text-based PDFs are read in JavaScript, including in Expo Go. Scanned PDFs that embed JPEG pages are sent to ML Kit one page at a time, up to 30 pages and 20 MB. Password-protected PDFs stop before extraction.

## Create the build

From the project directory, with Android Studio or a device connected:

```bash
npm install
npx expo run:android
```

`expo run:android` compiles a development build and installs it. After native dependencies change, run it again.

A cloud APK that installs on a Pixel 8 and launches on its own is:

```bash
npx eas-cli@latest build --platform android --profile preview
```

The preview profile sets `developmentClient` to false and `android.buildType` to `apk`. It does not use Expo Go or Metro. The development profile is the same kind of standalone APK, with the development environment name. `expo-dev-client` is not installed. Setting `developmentClient` to true would fail the build until that package is added. Production stays an Android App Bundle for a later store upload and is not submitted from here.

The Android package id is `com.clearit.app`.

## Try share and recognition

1. Open the development build, not Expo Go.
2. Share one image, PDF, or block of text to ClearIt from another app. The app opens on Capture. Sharing several files at once is refused.
3. For a photo or a scanned PDF, wait for the page progress, then correct the text.
4. Save is available only after SQLCipher verification succeeds. Until then the review screen still works, and the library continues to store synthetic samples only.

## Expo Go

Paste, the system photo picker, the document picker, the in-app camera, and text-based PDF reading stay available. Recognition shows that the development build is required, and you can type the text yourself. Incoming share does not appear in the Android share sheet.
