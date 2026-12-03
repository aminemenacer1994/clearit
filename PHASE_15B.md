# Phase 15B — swipe refinement

The four swipe meanings are unchanged: left simplifies, right marks the point read and advances, up bookmarks, down opens the source excerpt, tap opens details, undo restores the previous review snapshot.

Simplification still uses the two authored shorter strings on the card. Facts, dates, conditions, and warnings stay on the card. No swipe calls the explanation API.

## What a device pass still needs

This session did not run a release build. Before treating the gesture as finished, check it on hardware:

- Pixel 8, release or release-like build (not Expo Go): left, right, up, and down; a diagonal drag should spring back; a fast flick should commit; the card should follow the finger and snap back under the commit distance.
- Long text: a vertical drag in the middle of the excerpt scrolls; from the top, down opens evidence; from the bottom, up bookmarks. The same actions are on the buttons.
- Android back: a swipe that starts at the left or right screen edge should not move the card.
- Evidence sheet: the excerpt shown is the stored source line; closing it leaves the same card, wording, bookmark, and review mark. The sheet drag-to-close should not also swipe the card.
- TalkBack, the largest system text size, and Reduce motion. With a screen reader on, the buttons work and the card does not swipe underneath the reader.
- Interruptions: a second swipe during the return spring is ignored; backgrounding mid-drag does not commit that drag; the last committed card is still there on return.
- Empty deck, the last card, a point with no excerpt, and undo after simplify, bookmark, and understood.
- The first-run sample can be dismissed and should stay dismissed.
- While dragging, a development build logs a warning if more than a quarter of frames during the gesture exceed 25ms. That log is not a Pixel 8 trace. A release profile on the Pixel 8 is still required.
