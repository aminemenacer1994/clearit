# Intent-led UX audit

Date: 3 December 2026. Scope: every Expo Router screen under `src/app/`, sheets (`Sheet`), and primary user journeys, evaluated against the four product questions. Code fixes applied where weaknesses were confirmed in source. No EAS Update was published from this pass. No device session was run in CI.

## Four-question framework

| Question | Product intent | Primary surfaces |
| --- | --- | --- |
| **Can I get out?** | Obvious back, cancel, or undo; safe resume; confirmed destructive steps | All stack screens, capture phases, onboarding, sheets |
| **Is this worth my effort?** | Benefit before input; transparent cost; fewer redundant steps | Home intent grid, journeys, capture consent, tool boundaries |
| **I'm stuck.** | Recoverable errors, plain language, optional help | `ErrorState`, `EmptyState`, library encryption notice, Verify gate |
| **What do I do now?** | One primary objective, relevant next actions | `IntentionActionPanel`, Daily Clear, post-save capture, Home brief |

## Route inventory (audited)

| Route | Screen module | Exit | Worth | Stuck | Next |
| --- | --- | --- | --- | --- | --- |
| `/` | `HomeScreen` | Settings; tab bar | Intent grid + capture CTA | Brief null on engine failure (silent) | Continue / change review / Daily Clear |
| `/capture` | `CaptureScreen` | Chevrons per phase; error → choose | Consent + intention optional | `ErrorState` + recovery | Saved → record / journeys / library |
| `/library` | `LibraryScreen` | Back + tabs | Filters + search | Boot error recovery **fixed** | Intention panel, read, tools |
| `/deck` | `DeckScreen` | Back; onboarding BackHandler | Onboarding copy | Load error **fixed** (retry + Home) | Swipe + intention panel |
| `/record/[id]` | `RecordDeckScreen` | Back on all boot states **fixed** | Resume snapshot | Empty → library | Tools via deck |
| `/onboarding/*` | Onboarding / Learn | BackHandler | Demo deck | — | Complete → Home |
| `/journeys/exit` | `ExitJourneyScreen` | Back on all states **fixed** | Summary first | Record missing → library | `IntentionActionPanel` |
| `/journeys/worth` | `WorthJourneyScreen` | Same | Verdict before priorities | Same | Same |
| `/tools/*` | Contextual + advice tools | Back when loading **fixed** | Boundaries in copy | Record unavailable **fixed** | Save / evidence sheets |
| `/changes/[scope]/[id]` | `ChangeReviewScreen` | Back on load **fixed** | Relationship prerequisite copy | Boot error **fixed** | Swipe review + acknowledge |
| `/daily-clear` | `DailyClearScreen` | `HeaderBackButton` | Empty “clear for now” | Boot error **fixed** | Sections + finish |
| `/cases`, `/cases/[id]` | Cases | Back | — | Boot / not found **fixed** | Ledger + outcomes |
| `/recall` | `RecallScreen` | Back | Device-only answers | Boot error **fixed** | Search + correct |
| `/settings` | `SettingsScreen` | Back | Export confirm | Delete confirm (pre-existing) | Theme, export |
| `/preview` | `PreviewScreen` | Dev-only | — | — | — |

Dialogs and sheets: capture uses no system `Alert` except library export/delete (settings/library). Tool and journey flows use `Sheet` with explicit Close actions and backdrop dismiss (`Sheet.tsx`).

## Applied code changes

### Shared primitives

- `HeaderBackButton` in `src/components/ui/Header.tsx` — consistent stack back control.
- `ErrorRecoveryActions` in `src/components/ui/ErrorRecoveryActions.tsx` — **Open library**, **Home**, and **Go back** combinations for blocking errors (questions 1 and 4).

### Per-screen fixes

| Area | Issue | Fix |
| --- | --- | --- |
| Record read boot | Loading / error / no `documentId` had no back | `HeaderBackButton`; empty → **Open library** |
| Sample deck boot | Loading / error had no back | `HeaderBackButton`; error adds **Try again** + **Home** |
| Tools (Ask, Reply, TrueCost) | Loading / error headers lacked back | `HeaderBackButton` + `ErrorRecoveryActions` |
| Journeys exit / worth | Notes loading lacked back; error dead end | Back on draft load; library recovery on error |
| Advice tools (Protect, Forms, Decision) | Error dead end | `ErrorRecoveryActions` |
| Change review | Loading / error lacked back | Back + home/library recovery on error |
| Home **I'm stuck** tile | Routed to missing `/journeys/unstuck` | Same as other intents → **Capture** with `intent=unstuck` |
| Library boot | Loading / error lacked back | Back; unavailable → **Home** |
| Daily Clear, Recall, Cases, Case detail | Error dead end | Recovery actions |
| Capture (iOS share) | Error with no action | Dismiss / back recovery |

### Preserved (no change)

- Four-direction swipe semantics and accessibility toolbar.
- Forest / sage palette and `AppText` semantic colours.
- Local-first storage, synthetic gate, paywall flags off.
- Journey routes do not duplicate overview buttons (`showJourneyOverview={false}` on journey screens).
- Development-only surfaces (`/preview`, sample loaders, crosscheck fixtures) remain behind `__DEV__`.

### Not fixed in this pass (outstanding)

| Item | Severity | Notes |
| --- | --- | --- |
| Home brief fails silently if `openKnowledgeEngine` rejects | Low | No inline error; user still has capture CTA |
| Library density (filters, matching, export on one scroll) | Medium | Product/layout pass; not a navigation bug |
| `Unresolved` filter semantics | Low | No records transition to resolved without user flows |
| SQLCipher private storage on device | P0 | Requires native build verification (see `docs/REMEDIATION.md`) |
| Deep tool stacks need multiple backs | Low | By design (single stack + tabs); no duplicate “home” screens added |
| No in-app theme override | Low | Follows system scheme |
| Virtualized lists for large libraries | Performance | `ScrollView` pattern unchanged |

## Validation results

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | Passed |
| `npx expo lint` | Passed |
| `npm test` | 142 passed, 0 failed, 43 suites |

## Manual testing checklist — Pixel 8 (preview APK)

Use a **preview** or **development** build (not Expo Go) for storage and SQLCipher behaviour.

### Can I get out?

- [ ] From **Capture** paste/situation/review, back returns to previous phase or Home without losing saved documents.
- [ ] **Read** (`/record/[id]`) shows back while loading; error offers **Back to library**.
- [ ] **Example deck** and **onboarding** deck: back works during load; hardware back does not trap.
- [ ] **Settings → Delete local records**: confirm dialog; Cancel keeps data.
- [ ] **Library → Export**: confirm before share sheet.
- [ ] Sheets (evidence, notes): Close and backdrop dismiss.

### Is this worth my effort?

- [ ] **Home** intent tiles open capture with framing; optional intention on review.
- [ ] **Worth** / **Exit** journeys show summary before notes.
- [ ] Capture **consent** required before save when encryption verified.
- [ ] Tool screens show boundary / disclaimer copy at top or in cards.

### I'm stuck

- [ ] Airplane mode or force-stop app; reopen **Library** — error or empty with **Home**, not a blank screen.
- [ ] Open **Reply** without `documentId` — back + **Open library**.
- [ ] **Changes** with invalid id — back from loading state.
- [ ] iOS share intake banner on Capture shows dismiss/back.

### What do I do now?

- [ ] After save, capture shows **Open read deck**, journey shortcuts (if intention set), **Open library**.
- [ ] **Daily Clear** lists sections and **Finished for today**; empty state when nothing pending.
- [ ] Library record detail: **For your intention** vs **Suggested** labels differ.
- [ ] **Main tabs** (Home, Capture, Library) reachable from capture/library footers.

### Regression smoke

- [ ] Swipe four directions on personal and sample decks; haptics optional.
- [ ] No paywall or subscription prompts.
- [ ] Dark mode readable (no green-on-green body text).

## References

- Intent model: `src/intent/`, `AGENTS.md`
- Prior audit: `CLEARIT_AUDIT.md` §7
- Remediation: `docs/REMEDIATION.md`