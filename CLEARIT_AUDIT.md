# ClearIt implementation audit

Audit date: 3 December 2026. Read-only. No application code was changed.

Scope: the Expo app in `src/` and the Laravel API in `backend/`. Status describes what the code does today. A screen is not treated as a finished feature because its UI exists.

## Checks run

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed, exit 0 |
| `npx expo lint` | Passed, exit 0 |
| `npx expo-doctor` (1.21.9, 20 checks) | Passed, no issues |
| `npm test` (Node `tsx` test runner) | 88 passed, 0 failed, 25 suites |
| `backend/vendor/bin/phpunit` | 53 passed, 264 assertions |

Not run: a simulator, a device, Expo Go, a PostgreSQL server, a live model provider, or an authenticated API process. UI behaviour below is from source inspection plus unit tests. There is no `eas.json`, and no `ios/` or `android/` project in the tree (Continuous Native Generation).

## 1. Executive summary

The local product loop is real and covered by unit tests: sample swipe deck, SQLite personal knowledge, capture validation, record matching, change review, reply/ask/true-cost/protect/forms/decision/crosscheck, recall, cases, and an outcome ledger. The Laravel API for explanations and verification is also implemented and tested in memory.

A person using the current app still cannot store a private document. `openKnowledgeEngine` keeps the database synthetic-only until SQLCipher is present and a cipher check passes. Capture disables save in that state. Expo Go does not include `expo-ocr-kit` or the Android share target. iOS share is documented as not enabled.

Premium tools are local rule engines over document text, unlocked by a development entitlement fixture. RevenueCat is absent. The phone never calls `POST /api/v1/explanations`. Verify stays closed unless server flags and a client bearer token are configured. Daily Clear, push notifications, onboarding, and a path that marks a card resolved are absent.

Automated checks found no TypeScript errors, lint errors, dependency-doctor failures, or failing unit tests.

## 2. Feature matrix

One status per feature. Evidence is the closest implementation, not a claim of device testing.

### Core

| Feature | Status | Evidence |
| --- | --- | --- |
| Onboarding and navigation | Partially implemented | Expo Router stack in `src/app/_layout.tsx` and 18 route files. Home links to Capture, sample deck, Library, Recall, and Cases (`src/features/home/HomeScreen.tsx`). No onboarding route or first-run flow. |
| Home and Library | Implemented but untested | `HomeScreen`, `LibraryScreen`. Search, export, and delete are covered in `src/knowledge/knowledgeEngine.test.ts`. Opening Library reseeds the sample deck, sample matches, and contextual fixtures. UI was not run on a device. |
| Document capture and import | Requires native development build | `CaptureScreen` plus `src/capture/` (camera, photo picker, document picker, paste, Android `ACTION_SEND`). `capture.test.ts` covers validation, PDF text, and share intake. Save of non-synthetic text returns early while `encryption.syntheticOnly` is true (`CaptureScreen` `save`). |
| OCR and text extraction | Requires native development build | `src/capture/deviceOcr.ts` calls `expo-ocr-kit` only when the native module exists; otherwise it returns empty text. Text-layer PDFs are read in JavaScript (`src/capture/pdfText.ts`) and are unit tested. `docs/ios-share-extension.md` says the iOS Vision path has not been tested on a device. |
| Four-direction swipe engine | Fully implemented and tested | Left simplify, right understood, up bookmark, down evidence, tap details. `src/swipe/deckReducer.ts`, `SwipeDeckEngine.tsx`, `SwipeAccessibilityControls.tsx`. `deckReducer.test.ts`: 7 tests. Gesture feel was not run on a device. |
| Adaptive simplification | Partially implemented | Each card has two authored shorter strings. Swipe left steps `explanationLevels` from 0 to 2 and stops (`deckReducer.ts`, `src/fixtures/deck.ts`). Levels persist on the sample document (`src/knowledge/sampleDeck.ts`). Wording does not change with the reader or a model at swipe time. |
| Evidence and source references | Fully implemented and tested | Deck evidence sheet uses `card.evidence`. Knowledge tests cover bookmarks and evidence going stale when a source version is deleted. Sample evidence is fixture text. Server-side quotation checks exist in `backend/app/Domain/Explanation/` and are not called by the app. |
| Personal Impact | Partially implemented | Protect findings include a `personalImpact` string (`src/advice/protect.ts`, `src/advice/types.ts`). The API groups costs, dates, obligations, and options in `ExplanationPipeline::impact`. No Personal Impact screen, and the app does not call that API. |
| Translation and summaries | Partially implemented | Local summary text is produced by reply, ask, protect, forms, and decision. API accepts `locale` `en`, `ar`, `fr`, `es`, `de` (`CreateExplanationRequest`). A non-English locale with the default `local` driver adds `translation_unavailable` (`ExplanationPipeline`). The app has no locale control and no explanation client. |
| Reminders and notifications | Partially implemented | `reminders` table and `PersonalKnowledge.addReminder`. Case timelines read them (`src/records/store.ts`, `records.test.ts`). No screen creates a reminder. `expo-notifications` is not a dependency. Nothing is scheduled. |

### Intelligence

| Feature | Status | Evidence |
| --- | --- | --- |
| Personal Knowledge Engine | Requires native development build | `PersonalKnowledge`, migrations, `openKnowledgeEngine`. `knowledgeEngine.test.ts` covers migrations, rollback, duplicates, fact correction, search, export, and deletion. Private imports throw `synthetic-only` until encryption verifies. |
| Document Intelligence | Partially implemented | On-device extractors: `src/matching/normalise.ts`, `src/contextual/*`, `src/advice/*`, `src/crosscheck/extract.ts`. Server pipeline: local extractor plus optional HTTP model (`ExplanationPipeline`, `HttpLanguageModel`). The phone has no client for `POST /api/v1/explanations`. |
| Change Detection | Fully implemented and tested | `src/matching/detectChanges.ts`, `matching.test.ts`, `ChangeReviewScreen`, route `src/app/changes/[scope]/[id].tsx`. Persistence tests keep a comparison hidden until the link is confirmed. |
| Adaptive Understanding | Partially implemented | Stored explanation level, bookmark, and reviewed flags per card. Review is explicitly not resolution (`knowledgeEngine.test.ts`). Copy is fixed. |
| Smart record matching | Fully implemented and tested | `src/matching/matchRecords.ts`, `src/knowledge/recordMatching.ts`, `MatchingPanel.tsx`. Tests cover organisation, account, hash duplicates, rejection, and unlink. Library seeds `prepareSampleMatches` on each open. |
| Personal Opportunity Engine | Fully implemented and tested | `src/matching/opportunities.ts` returns check prompts. Tests require that suggestions do not claim a saving, an entitlement, or fraud. Shown through the change-review deck (`src/matching/reviewDeck.ts`). |
| Resolution Engine | Partially implemented | `resolution_status` defaults to `unresolved` (`src/knowledge/migrations.ts`). Library has an Unresolved filter. No write sets `resolved` anywhere under `src/`. |
| Daily Clear | Missing | No route, module, table, or test for a daily review. |
| Outcome Ledger | Fully implemented and tested | `src/records/ledger.ts`, `LedgerHistoryView.tsx`, Case screen. `records.test.ts` covers partial refunds, recurring windows, and duplicate amounts. UI was not run on a device. |

### Premium

Entitlements come from `readEntitlementFixture` (`src/entitlements/fixtures.ts`). The snapshot says billing is not connected. `verify` is false in both the free and pro fixtures. Tools are reachable from `ContextualToolLauncher` on the sample deck and on a selected library record. Home links to TrueCost, Protect, Forms, Decision, and Crosscheck only when `__DEV__` is true.

| Feature | Status | Evidence |
| --- | --- | --- |
| Reply | Implemented but untested | `src/contextual/reply.ts`, `ReplyToolScreen`. One unit test: missing information is highlighted. Drafts are rule-based. |
| Protect | Fully implemented and tested | `src/advice/protect.ts`, `ProtectScreen`, `advice.test.ts` (incomplete contract, contradictions, clause reading). |
| Forms | Fully implemented and tested | `src/advice/forms.ts`, `FormsScreen`. Checklist tests include sensitive fields. |
| TrueCost | Fully implemented and tested | `src/contextual/trueCost.ts`, `TrueCostToolScreen`, `contextual.test.ts` (intro vs recurring, currency conflict, user-entered price, pro-rata). Compare alternatives follow the fixture flag `truecost.compare`. |
| Verify | Requires external configuration | Client gate is hard-coded closed (`src/verify/gate.ts`). Server flags `CLEARIT_VERIFY_*` default false (`backend/config/clearit.php`). `readVerifyTransport` runs only when `EXPO_PUBLIC_CLEARIT_API_URL` and `EXPO_PUBLIC_CLEARIT_API_TOKEN` are set. `crosscheck.test.ts` covers the closed gate and redaction. |
| Ask | Fully implemented and tested | `src/contextual/ask.ts`, `AskToolScreen`. Tests cover not-found follow-ups and gap questions. Answers stay on stored excerpts. |
| CrossCheck | Fully implemented and tested | `src/crosscheck/compare.ts`, `CrosscheckScreen`, seven tests. Screen always offers bundled synthetic records from `src/fixtures/crosscheckDocuments.ts` alongside library text. |
| Recall | Fully implemented and tested | `src/records/recall.ts`, `RecallScreen`. Tests: answers from excerpts, silence when nothing matches, ignored rejected or unlinked records. |
| Decision | Fully implemented and tested | `src/advice/decision.ts`, `DecisionScreen`. Tests: equal confirmed facts stay equal; unknown costs stay unknown. |
| Case | Fully implemented and tested | `src/records/store.ts` `LocalRecords`, `CasesScreen`, `CaseScreen`. Tests cover timeline order and deleted sources dropping out of counted outcomes. |

### Infrastructure

| Feature | Status | Evidence |
| --- | --- | --- |
| SQLite and encrypted storage | Requires native development build | `app.json` sets `expo-sqlite` `useSQLCipher: true`. `src/knowledge/encryption.ts` checks `PRAGMA cipher_version` and that rows stay hidden without the key. A SecureStore key alone is treated as not encrypted (`decideStorageMode`). Separate analytics DB: `clearit-analytics.db`. |
| Laravel backend | Fully implemented and tested | Routes in `backend/routes/api.php`: register, login, logout, usage, safeguards, explanations, verifications. PHPUnit 53 passed. The mobile app does not call the explanation routes. |
| PostgreSQL | Requires external configuration | `backend/.env.example` uses `DB_CONNECTION=pgsql`. `backend/README.md` says tests use in-memory SQLite. This audit did not create a database or run migrations against PostgreSQL. |
| AI provider integration | Requires external configuration | Default `CLEARIT_AI_DRIVER=local` (`DisabledLanguageModel` / local extractor, no outbound call). HTTP chat completions: `backend/app/Domain/Ai/HttpLanguageModel.php`. `SafeguardGate::assertProviderTransmission` blocks HTTP until training is `disallow`, retention is `none`, handling is verified, and URL, key, and model are set. |
| Authentication | Partially implemented | Server bearer tokens: `AuthController`, `TokenIssuer`, `AuthenticateApiToken`. No login screen, no secure token store on the device. Verify expects a token compiled from `EXPO_PUBLIC_CLEARIT_API_TOKEN`. |
| Subscriptions and RevenueCat | Mock or synthetic data | `src/entitlements/fixtures.ts` only. No purchases SDK in `package.json`. |
| Analytics | Partially implemented | `AnalyticsLog` stores four local count events: `library_opened`, `search_performed`, `export_completed`, `deletion_completed`. No upload and no third-party SDK. A test checks that deleting personal records leaves analytics rows in place. |
| Offline functionality | Partially implemented | Deck, library, capture review, matching, advice, cases, and recall use local SQLite or pure functions. Verify and the explanation API need a network. There is no connectivity probe. Capture still cannot save private text offline or online until encryption verifies. |
| Android and iOS compatibility | Requires native development build | `app.json` targets both platforms, bundle `com.clearit.app`. Android share and ML Kit OCR are specified in `docs/android-development-build.md` and need `npx expo run:android` or an EAS development build. iOS share extension is not enabled (`docs/ios-share-extension.md`). No EAS profile file. |

## 3. Implementation evidence

Mobile unit tests, all passing:

- `src/swipe/deckReducer.test.ts` (7)
- `src/knowledge/knowledgeEngine.test.ts` (14)
- `src/capture/capture.test.ts` (11)
- `src/matching/matching.test.ts` (12)
- `src/matching/persistence.test.ts` (7)
- `src/contextual/contextual.test.ts` (10)
- `src/advice/advice.test.ts` (9)
- `src/records/records.test.ts` (5)
- `src/crosscheck/crosscheck.test.ts` (13)

Backend tests that passed as part of the 53: `ExplanationApiTest`, `VerifyApiTest`, `HttpLanguageModelTest`, `ExplanationRulesTest`, `SafeUrlTest`, `VerifyAssessmentTest`, plus Laravel example tests.

Routes and screens:

| Route | Screen |
| --- | --- |
| `/` | `src/features/home/HomeScreen.tsx` |
| `/capture` | `src/features/capture/CaptureScreen.tsx` |
| `/deck` | `src/features/deck/DeckScreen.tsx` |
| `/library` | `src/features/library/LibraryScreen.tsx` |
| `/recall` | `src/features/records/RecallScreen.tsx` |
| `/cases`, `/cases/[id]` | `CasesScreen`, `CaseScreen` |
| `/changes/[scope]/[id]` | `ChangeReviewScreen` |
| `/tools/reply`, `ask`, `truecost`, `protect`, `forms`, `decision`, `crosscheck` | Matching feature screens |
| `/preview` | Dev component gallery, linked from Home only in `__DEV__` |

State is React local state plus SQLite. The swipe session is a pure reducer (`deckReducer`) persisted through `PersonalKnowledge`. There is no global client store and no explanation-API client.

## 4. Missing functionality

- Daily Clear.
- Onboarding.
- A control that marks resolution (`resolution_status` is only ever the default `unresolved`).
- A UI to create reminders, and any notification scheduling.
- Device login, token storage, and calls to `POST /api/v1/explanations`.
- RevenueCat or any other billing SDK.
- iOS share extension (`docs/ios-share-extension.md`).
- `eas.json` and a recorded development, preview, or production build.
- In-app language selection.

## 5. Broken functionality

No failing test, type error, or lint error was reproduced.

Behaviours that stop a flow on purpose, and are easy to mistake for bugs:

- Capture save does nothing useful for private text while the database is synthetic-only. The screen sets a warning and returns (`CaptureScreen` `save`).
- OCR returns empty text when `ExpoOcrKit` is missing, which is Expo Go (`deviceOcr.ts`).
- Verify returns unable-to-verify and sends nothing while `readVerifyGate()` stays closed.
- Live private explanation processing returns 403 until `CLEARIT_LIVE_PROCESSING_ENABLED` and every safeguard check pass (`SafeguardGate`).

## 6. Mocked functionality

- Home, deck, and library content is seeded from `src/fixtures/deck.ts`, `src/matching/sampleMatches.ts`, `src/fixtures/contextualDocuments.ts`, and `src/fixtures/crosscheckDocuments.ts`.
- Entitlements are a fixture. Both tiers set `fixture: true`.
- Crosscheck always lists those bundled documents next to whatever is in SQLite.
- Server tests use `ScriptedLanguageModel`, `ScriptedSourceRetrieval`, and `SyntheticDocuments`. The default API driver is `local`, which does not call a model.
- Analytics events are local rows, not a product analytics backend.

## 7. UI/UX weaknesses

Inspected from source. Not from a device pass.

- **First launch.** Home is a stack of equal buttons. In development it also lists component preview and five fixture tools. There is no short first-run explanation of capture, swipe, or why save is disabled.
- **Information density.** The sample deck shows swipe instructions, the card, six accessibility buttons, and six contextual tools (`DeckScreen`, `ContextualToolLauncher`). Library stacks an encryption notice, search, four filters, related-record controls, the record list, fact correction, export, and delete.
- **Extra steps.** Reply, Ask, TrueCost, Protect, Forms, and Decision sit behind a library record or the sample deck. Production Home does not link them. `__DEV__` Home links only some of them, and only to fixture ids.
- **Duplicates.** Sample cards are prepared both by the deck and by every Library open. Crosscheck is on the library and, in development, on Home. Swipe directions are repeated as buttons (appropriate for accessibility, crowded on a phone).
- **Library correction.** “Save correction” writes only `facts[0]` (`LibraryScreen`).
- **Destructive action.** “Delete local records” runs `deleteAllPersonalData` on press, with no confirm step.
- **Unresolved filter.** It cannot show a different set over time, because nothing becomes resolved.
- **Placeholder copy.** Encryption subtitle and caution banner use implementation language (“SQLCipher”, “synthetic”). Empty library copy says synthetic samples appear after they are stored.
- **Dark mode.** `AppThemeProvider` follows `useColorScheme`. `app.json` sets `userInterfaceStyle: automatic`. There is no in-app override. Light and dark palettes exist in `src/theme/colors.ts`.
- **Accessibility.** Buttons use `accessibilityRole="button"`. Swipe has a toolbar of labelled actions (`SwipeAccessibilityControls`). Text inputs set `maxFontSizeMultiplier`. Coverage is uneven: many library, matching, and tool buttons rely on the visible label only. No screen-reader or dynamic-type pass was run.
- **Swipe quality.** Thresholds and Reanimated gestures are implemented (`gestureThresholds.ts`, `SwipeDeckEngine.tsx`). Haptics go through `expo-haptics`. This audit did not feel the gesture.
- **Responsiveness.** Layout is portrait phone UI (`app.json` orientation portrait) with `Screen` scroll views. No tablet layout. Lists use `ScrollView`, not a virtualized list.
- **Navigation.** A single stack with back chevrons. No tabs. Deep tools require several backs to return home.

## 8. Security and privacy risks

- **P0 — Private storage is plaintext until a native cipher check passes.** The UI says so, and private imports are rejected. A key in SecureStore is not encryption (`encryption.ts` comment and tests). Shipping Expo Go as the way to read personal documents would store nothing private, or, if the gate were bypassed, store it in plaintext SQLite.
- **P1 — `EXPO_PUBLIC_CLEARIT_API_TOKEN`.** `src/verify/apiTransport.ts` sends that value as `Authorization: Bearer`. `EXPO_PUBLIC_*` values are bundled into the client. A real user token must not be placed there.
- **P1 — Export shares the personal JSON.** Library Export calls `Share.share` with `JSON.stringify` of `exportPersonalData()`. The knowledge test says secrets (the database key) are omitted. Document text and facts are included, which is the point of export, and the share sheet can hand that file to another app.
- **P1 — Delete has no confirmation.** One press wipes personal rows.
- **P1 — Auth is server-only.** Register and login issue a 30-day bearer token (`clearit.php` `token_ttl_days`). The app never logs in. Anyone who later embeds a long-lived token in the binary shares that account.
- **P2 — SQL identifier interpolation.** `PRAGMA key = '${key}'` uses the stored key. The key is checked as 64 hex characters before use (`openKnowledgeEngine`).
- Controls that are in place: synthetic-only gate; capture consent error code; verify query redaction (`src/verify/redactQuery.ts`, `safeLink.ts`); server consent flag; injection scanner; evidence and number checks; log redaction (`LogRedactor`, `CLEARIT_REDACT_LOGS=true`); explanation retention default 15 minutes and max 60; provider transmission blocked until data-handling flags are set; verify retrieval closed until provider, security, and evidence flags are set; analytics DB is separate and limited to four event names.

No live provider, database, or device keychain was inspected.

## 9. Performance issues

No profiler or release build was run. Static issues:

- **P1.** Every Library open awaits `prepareSampleDeck`, `prepareSampleMatches`, and `prepareContextualFixtures` before showing rows (`LibraryScreen`).
- **P2.** Library, cases, and tool screens render through `ScrollView` (`src/components/ui/Screen.tsx`). Cost grows with every record and fact.
- **P2.** Crosscheck loads `readLatestExtractedText` for every library row on mount (`CrosscheckScreen`).
- **P2.** Each screen calls `openKnowledgeEngine()`, which opens personal, cipher-check, and analytics databases and may run the cipher probe.
- Deck gestures use Reanimated worklets. That part is structured for UI-thread animation. It was not timed.

## 10. External configuration requirements

Backend (`backend/.env.example`), all required before the matching feature is live:

| Variable | Current default | Needed for |
| --- | --- | --- |
| `APP_KEY` | empty | Laravel |
| `DB_*` | PostgreSQL `clearit` / user `clearit` | API persistence |
| `CLEARIT_LIVE_PROCESSING_ENABLED` | `false` | Private documents on the API |
| `CLEARIT_SAFEGUARDS_VERIFIED` | `false` | Same gate |
| `CLEARIT_AI_DRIVER` | `local` | `http` for a real model |
| `CLEARIT_AI_BASE_URL`, `CLEARIT_AI_API_KEY`, `CLEARIT_AI_MODEL` | empty | HTTP provider |
| `CLEARIT_AI_DATA_HANDLING_VERIFIED` | `false` | Must be true, with training `disallow` and retention `none` |
| `CLEARIT_VERIFY_ENABLED`, `CLEARIT_VERIFY_PROVIDER_VALIDATED`, `CLEARIT_VERIFY_SECURITY_VALIDATED`, `CLEARIT_VERIFY_EVIDENCE_VALIDATED` | `false` | Verify |
| `CLEARIT_VERIFY` sources | `sources` is `[]` in config | At least one allowed retriever |

App:

| Item | Status |
| --- | --- |
| `EXPO_PUBLIC_CLEARIT_API_URL` | Unset. Verify transport stays undefined. |
| `EXPO_PUBLIC_CLEARIT_API_TOKEN` | Unset. Do not ship a user token through this variable. |
| EAS project / `eas.json` | Absent. Cloud builds are documented only as a command in `docs/android-development-build.md`. |
| RevenueCat keys | No integration. |
| Push credentials | No notification library. |

`php artisan clearit:prune-results` must be scheduled or explanation bodies remain until the retention window is pruned manually.

## 11. Android and iOS testing requirements

No device or simulator session was run in this audit. Before calling capture, OCR, encryption, or swipe done:

**Android development build** (`docs/android-development-build.md`)

1. `npx expo run:android` or `eas build --profile development --platform android` after an EAS project exists.
2. Confirm `PRAGMA cipher_version` and that Library reports encryption verified, then save a non-synthetic capture and read it back after a restart.
3. Confirm a photo and a scanned PDF produce editable text via ML Kit, and that a password-protected PDF stops.
4. Share one JPEG, PNG, WEBP, GIF, PDF, or text file into the app. Confirm multi-file and links are refused.
5. Run the swipe deck with VoiceOver/TalkBack equivalents (TalkBack) and with the largest system text size.
6. Confirm the sample deck, library filters, a confirmed match, Crosscheck, Recall, and a case timeline on a physical phone.

**iOS**

1. Development build. Expo Go will not load `expo-ocr-kit`.
2. Camera, photo picker, document picker, and paste, including a text-layer PDF.
3. On-device Vision OCR for a photo and a scanned PDF. The repo states this path is untested.
4. Share extension is out of scope until a config plugin and App Group exist. Do not treat Android share as iOS coverage.
5. SQLCipher verification and a non-synthetic save, same as Android.
6. VoiceOver, Dynamic Type, and dark mode on the deck and library.
7. Confirm `expo-sharing` iOS remains disabled so the unsupported share-extension launch is not turned on by accident (`app.json`).

**API, separate from the phone**

1. PostgreSQL migrate and `php artisan serve` against `.env`, not only PHPUnit’s SQLite.
2. Register, call `POST /api/v1/explanations` with `synthetic: true`, then with a private document and expect 403 while the live flags are false.
3. Turn on the HTTP provider only after the data-handling contract is verified. Confirm malformed model JSON is rejected (`ModelOutputReader`, `StrictSchema`).
4. Leave Verify closed until a retrieval provider is reviewed. Then test https-only sources (`SafeUrl`).

## 12. Prioritised remediation roadmap

Do not treat this list as implemented work. Order is suggested only.

### P0 — Critical blocker

1. Produce an Android and iOS development build and verify SQLCipher on device. Until `encryption.state` is `verified`, private capture cannot be stored. This is the gate in `decideStorageMode` and `CaptureScreen`.
2. Keep bearer tokens out of `EXPO_PUBLIC_*`. Add a device login that stores the server token in SecureStore before Verify or explanations are pointed at a real API.

### P1 — Important

3. Connect the app to `POST /api/v1/explanations` only after the live-processing and provider gates are intentionally opened. Surface `translation_unavailable` and partial cards in the deck instead of only local fixture copy.
4. Add a resolution action that sets `resolution_status`, or remove the Unresolved filter until that action exists.
5. Add reminder creation on a case, then notifications in a dev build (`expo-notifications` is not installed).
6. Confirm destructive delete, and stop correcting only the first fact.
7. Stop reseeding fixtures on every Library open once real documents exist. Keep fixtures behind an explicit sample action.
8. Add `eas.json` and record one development build per platform.
9. Replace the entitlement fixture with a real subscription source when billing is in scope. RevenueCat is not in the project.
10. Schedule `clearit:prune-results` in any environment that stores explanation bodies.

### P2 — Improvement

11. Add a short first-run path: capture, swipe meanings, and the encryption state in plain language.
12. Reduce the deck and library stacks (tools behind one action, filters on one row).
13. Virtualize library and case lists.
14. Cache one open SQLite connection instead of opening the engine per screen.
15. iOS share via a config plugin and App Group, as sketched in `docs/ios-share-extension.md`, after a device test plan exists.
16. Daily Clear, if it is still in the product scope. There is no stub to extend.
17. In-app appearance override. System dark mode already works in code.

### P3 — Optional

18. Product analytics beyond four local counters.
19. Tablet layout.
20. Remove the Expo template `README.md` reset-project instructions so they are not followed by mistake.
21. Device gesture tuning for swipe thresholds after a phone pass.

## Classification key

- **Fully implemented and tested** — behaviour is in the app or API and an automated test passed in this audit. Device UI was still not executed.
- **Implemented but untested** — behaviour is in the UI with little or no automated coverage of that screen.
- **Partially implemented** — a slice exists; the feature as named does not.
- **Mock or synthetic data** — the user-facing source is a fixture.
- **Requires native development build** — Expo Go cannot complete the feature.
- **Requires external configuration** — code exists and stays off until env, keys, or a database are set.
- **Missing** — no implementation found.
