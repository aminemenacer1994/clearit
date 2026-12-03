# ClearIt integration and completeness matrix

Phase **14C** (real data integration). Updated 3 December 2026.

Status key: **Real** = uses device storage or validated local engines; **Fixture** = isolated demo path; **Closed** = intentionally off; **Needs device** = requires a development build on hardware.

| Flow | Status | Evidence |
| --- | --- | --- |
| Capture → library | Real (gated) | `CaptureScreen` saves via `importDocument`; blocked when `encryption.syntheticOnly` |
| Capture → swipe cards | Real | `cardSeedsFromText`, `processImportedDocument`, `/record/[documentId]` |
| Sample swipe deck | Fixture | `/deck` + `fixtures/deck.ts`; does not auto-seed library |
| Library search | Real | `PersonalKnowledge.searchLibrary` over stored versions |
| Library fixtures on open | Removed | No `prepareSample*` on library open (14C) |
| Change review | Real | `MatchingPanel`, `/changes/...` |
| Daily Clear | Real | `buildDailyClear`, `/daily-clear` |
| Resolution | Real | `markReviewedCardsResolved`, explicit deck button |
| Premium tools (Reply, Ask, …) | Real | Rule engines over `resolveDocumentContext` + stored text |
| TrueCost compare alternatives | Fixture (`__DEV__`) | Hidden in release builds |
| Crosscheck bundled docs | Fixture (`__DEV__`) | `CrosscheckScreen` |
| Verify API | Closed | `readVerifyTransport()` returns undefined |
| Explanation API | Closed until sign-in | `explanation/client` + SecureStore token |
| API base URL | Guarded | `auth/session.readApiBaseUrl` HTTPS only, no localhost |
| Entitlements | Fixture | `entitlements/fixtures.ts` |
| Analytics | Real (local) | `clearit-analytics.db` counters only |
| RevenueCat | Missing | Not in scope for 14C |
| Onboarding | Missing | Not in scope for 14C |
| Device login + bearer token | Missing | Server auth exists; mobile session not wired |
| Private SQLCipher storage | Needs device | `decideStorageMode` |

## Backend (Laravel)

| Route | Mobile client | Tests |
| --- | --- | --- |
| `POST /api/v1/explanations` | Not called | `ExplanationApiTest` |
| `POST /api/v1/verifications` | Not called (Verify closed) | `VerifyApiTest` |
| Auth register/login | Not called | Feature tests |

Standalone Android/iOS builds must set `EXPO_PUBLIC_CLEARIT_API_URL` to a **public HTTPS** origin if remote features are enabled later. Do not use `localhost`. Do not place user bearer tokens in `EXPO_PUBLIC_*`.

## New user experience

- Empty library copy explains capture vs sample deck (`LibraryScreen`).
- Library is not pre-filled with synthetic records in production or development.
- **Try sample deck** remains the isolated example path.

## Testing (synthetic documents)

Use `isSynthetic: true` imports in unit tests (`knowledgeEngine.test.ts`, `dailyClear.test.ts`, `localExtractor.test.ts`) until device encryption is verified for private text.

Phase 14C stops here. Later phases: device login, explanation client with consent, subscription source, onboarding.