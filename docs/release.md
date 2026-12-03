# ClearIt release configuration

Profiles live in `eas.json`. Nothing in this pass submits a build or sends a listing for review.

| Profile | Distribution | Android artifact | iOS | Purpose |
| --- | --- | --- | --- | --- |
| development | internal | APK, `developmentClient: false` | device IPA, not a simulator build | Standalone native binary for development. `expo-dev-client` is not installed, so this profile does not load JavaScript from Metro. |
| preview | internal | APK, `developmentClient: false` | device IPA | Installable release APK. It launches without Expo Go, Metro, or a connected computer. |
| production | store | AAB | store IPA | Store binary. Not built in this pass. |

`android.versionCode` is 1 and `ios.buildNumber` is 1, read from `app.json` (`cli.appVersionSource` is `local`). Auto-increment is off.

Android keeps the camera, vibration, and legacy storage permissions limited to Android 12 and earlier. Microphone, overlay, broad photo and video access, location, and notifications are blocked in `app.json`. The EAS Android image for SDK 58 uses Node.js 22. The `node` field is not overridden.

Submit profiles exist and do not run by themselves:

- `internal` targets the Play internal track as a draft.
- `production` targets the Play production track as a draft and sets `changesNotSentForReview`. There is no service-account key in the repo.
- iOS submit is not configured. Apple ID, team ID, and App Store Connect app ID are absent, so this pass does not claim an App Store build.

No `EXPO_PUBLIC_` API URL or token is set in any profile. The app does not call localhost from a standalone build. Verify stays closed and attaches no bearer token.

`.easignore` is what EAS CLI uploads against. It keeps `.env` files, keystores, service-account JSON, and the Laravel `backend/` directory out of the project archive. `backend/.env` is also ignored by `backend/.gitignore`.

The Pixel 8 install is the preview APK:

```bash
npx eas-cli@latest build --platform android --profile preview
```

That command is not run by this configuration pass. The EAS CLI is already logged in. The project is not linked yet: there is no `extra.eas.projectId`, so run `npx eas-cli@latest init` before the build. Do not pass `--submit`, and do not start an iOS build.

## Store assets present in the repo

- App icon paths in `app.json`: `./assets/images/icon.png`, Android adaptive icon images, and `./assets/expo.icon`.
- Splash image path: `./assets/images/splash-icon.png`.

## Not prepared

- Hosted privacy-policy URL. The disclosure text is `docs/privacy.md`.
- Support URL or email. See `docs/support.md`.
- Phone screenshots, feature graphic, and short/full store descriptions.
- Play Console app, Data safety form, and content rating.
- Apple privacy nutrition labels and export-compliance paperwork. SQLCipher is requested in the Expo config, so encryption export status is not declared.
- EAS project id. `eas build` still needs `eas init` on an Expo account. This pass did not run it.
