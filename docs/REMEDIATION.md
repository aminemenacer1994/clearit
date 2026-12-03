# ClearIt Phase 14A — Critical remediation

Date: 3 December 2026. Scope: verify `CLEARIT_AUDIT.md` P0/P1 findings against the current tree, apply code fixes where confirmed, and record validation. No device or simulator session was run in this pass.

## Validation summary

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed |
| `npx expo lint` | Passed |
| `npx expo-doctor` (20 checks) | Passed |
| `npm test` (tsx) | 91 passed, 0 failed, 25 suites |
| `backend/vendor/bin/phpunit` | 53 passed, 265 assertions |
| `npx expo export --platform android` | Passed (bundle ~7.8MB HBC) |

## P0 — Critical blockers

### P0-1 — Private storage until SQLCipher verifies on device

| Field | Value |
| --- | --- |
| Audit severity | P0 |
| Verified root cause | `openKnowledgeEngine` and `decideStorageMode` keep `syntheticOnly` until `readCipherVersion` and `verifySqlCipher` pass. Private imports throw `synthetic-only` via `assertWritable`. Behaviour unchanged and correct in source. |
| Applied fix | None (by design). Gate must be validated on a native binary with `expo-sqlite` SQLCipher enabled (`app.json` plugin). |
| Validation | `knowledgeEngine.test.ts` and `encryption` tests still pass. No bypass found in code review. |
| Outstanding blocker | Physical Android/iOS build must confirm `PRAGMA cipher_version`, encrypted save, and restart read-back. |
| New APK required? | **Yes** — SQLCipher verification cannot complete in Expo Go or this CI pass. Use EAS `preview` or `development` profile (`eas.json`). |

### P0-2 — Bearer tokens must not ship via `EXPO_PUBLIC_*`

| Field | Value |
| --- | --- |
| Audit severity | P0 (roadmap item 2) |
| Verified root cause | Audit referenced an older `readVerifyTransport` that read `EXPO_PUBLIC_CLEARIT_API_TOKEN`. Current `src/verify/apiTransport.ts` always returns `undefined` and documents why. |
| Applied fix | Already present before 14A. `crosscheck.test.ts` asserts env vars do not enable transport. |
| Validation | Test `does not build a transport from public environment variables` passed. |
| Outstanding blocker | Device login and SecureStore-backed session are still missing; Verify and explanations cannot use a user token until that ships. |
| New APK required? | No for this finding; yes before any authenticated API feature is enabled. |

## P1 — Important

### P1-1 — `EXPO_PUBLIC_CLEARIT_API_TOKEN` in client

| Field | Value |
| --- | --- |
| Audit severity | P1 (security §8) |
| Status | **Fixed** (see P0-2). |
| New APK required? | No |

### P1-2 — Export shares personal JSON via system share

| Field | Value |
| --- | --- |
| Audit severity | P1 |
| Verified root cause | Export is intentional; risk is user sharing without understanding scope. |
| Applied fix | Library Export shows a confirmation `Alert` before `Share.share`, stating that document text and facts may leave the device and that DB keys are omitted. |
| Validation | Manual UI not run on device; lint/typecheck/test pass. |
| Outstanding blocker | None for confirmation UX. |
| New APK required? | **Yes** for Pixel 8 users to receive the UI change in a standalone build. OTA may apply if runtime version matches. |

### P1-3 — Delete local records without confirmation

| Field | Value |
| --- | --- |
| Audit severity | P1 |
| Verified root cause | Audit predates current `LibraryScreen`. |
| Applied fix | Already present: destructive `Alert` with Cancel / Delete. |
| Validation | Source verified; no code change in 14A. |
| Status | **Fixed** (pre-14A). |
| New APK required? | Only if an older APK without the dialog is still installed. |

### P1-4 — Auth server-only; no device login

| Field | Value |
| --- | --- |
| Audit severity | P1 |
| Verified root cause | Laravel `AuthController` issues tokens; mobile has no login route or SecureStore session. |
| Applied fix | None in 14A (out of scope for minimal remediation; no partial login stub added). |
| Outstanding blocker | Implement login UI, token storage, and wire Verify/explanation clients when product opens those gates. |
| New APK required? | Yes when login ships. |

### P1-5 — Reseed fixtures on every Library open

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 7; performance §9) |
| Verified root cause | Production builds no longer reseed on every open (`__DEV__` guard). Dev still reseeded even after non-synthetic documents existed. |
| Applied fix | Dev seeding runs only when `__DEV__ && !hasNonSyntheticDocuments()`. |
| Validation | New `hasNonSyntheticDocuments()` on `PersonalKnowledge`; tests pass. |
| Status | **Fixed** for production; **improved** for development. |
| New APK required? | No (production path already skipped fixtures). |

### P1-6 — Library corrects only `facts[0]`

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 6) |
| Applied fix | Facts are selectable via `ListItem`; correction applies to `correctingFactId`. Save disabled until a fact is chosen. |
| Validation | Typecheck and tests pass. |
| New APK required? | **Yes** for standalone users (or OTA). |

### P1-7 — No resolution action; Unresolved filter useless

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 4) |
| Applied fix | `PersonalKnowledge.markDocumentResolved(documentId)`; Library “Mark resolved” with confirmation. Deck review still does not set resolution (test unchanged). |
| Validation | New test `marks a document resolved only through an explicit call`. 91 tests pass. |
| New APK required? | **Yes** for standalone users (or OTA). |

### P1-8 — Missing `eas.json`

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 8) |
| Verified root cause | Audit dated before `eas.json` and `app.json` `extra.eas.projectId` were added. |
| Status | **Fixed** (pre-14A). Profiles: development, preview, production; preview APK documented in `docs/release.md`. |
| New APK required? | N/A — configuration only. |

### P1-9 — Connect app to `POST /api/v1/explanations`

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 3) |
| Status | **Unresolved** (intentionally off until live-processing and provider gates are opened). No client added in 14A. |
| New APK required? | When feature is implemented. |

### P1-10 — Schedule `clearit:prune-results`

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 10) |
| Verified root cause | `backend/routes/console.php` schedules `clearit:prune-results` hourly. Command covered in `ExplanationApiTest`. |
| Status | **Fixed** (pre-14A). |
| New APK required? | No (server-side). |

### P1-11 — RevenueCat / real entitlements

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 9) |
| Status | **Unresolved** — fixtures remain; billing out of scope for 14A. |
| New APK required? | When billing ships. |

### P1-12 — Reminders and notifications

| Field | Value |
| --- | --- |
| Audit severity | P1 (roadmap item 5) |
| Status | **Unresolved** — `expo-notifications` not installed; no creation UI. |
| New APK required? | When notifications ship. |

## Other audit items checked (not P0/P1)

| Finding | Status |
| --- | --- |
| Broken tests / lint / types | **Not reproducible** — all green. |
| Capture save while synthetic-only | **Not a bug** — documented gate; unchanged. |
| OCR empty without native module | **Not reproducible as bug** — requires dev/preview build. |
| Verify gate closed | **By design** — unchanged. |
| Duplicate Android permissions in `app.json` | **Not fixed** — cosmetic config noise; no functional change in 14A. |

## Phase 14A exit

- Code changes: `PersonalKnowledge` resolution and `hasNonSyntheticDocuments`; `LibraryScreen` UX (resolution, fact selection, export confirm, dev seeding guard).
- **Stop here** — Phase 14A complete. Next step for product: build preview APK, verify SQLCipher on Pixel 8, then decide on login and explanation API wiring.

## Recommended next build

```bash
npx eas-cli@latest build --platform android --profile preview
```

Do not claim SQLCipher or Library UX fixes are verified on a physical device until that build is installed and exercised.