# Plan: four small repairs

One branch, `fix/small-repairs-431`, one commit for each issue. No words on a page change.

## Browser tests on an old build (#431)

- `pnpm build` runs `next build` through `frontend/scripts/build.mts`, which records a fingerprint of the source files in `.next/source-hash`.
- Each Playwright config that serves the build runs `build.mts --check` first and stops with one line. The container tests build their own images, so they need no check.
- The fingerprint is of contents, not file times: CI, a restored cache or a change of branch can give files any time.
- Test: `frontend/build-stamp.test.ts`.

## An engine leak at the rear of the car (#459)

- Where we took the end from the part (the engine, or a tailpipe reading) and the tester's words put the fault at another end or in the middle, the mark goes under the middle with a note. "Back" counts as rear.
- Only the words about that fault count, or a place that stands alone. An end of the engine or of a mounting stays with the engine, and another part's place denies nothing.
- Test: the generated cases at the end of `frontend/src/components/car3d/places.test.ts`.

## The focus when the 3D drawing fails (#442)

- "Try 3D again" takes the focus when the drawing or any button under it had it, and never from elsewhere.
- Test: `frontend/src/components/car3d/PartComparison.test.tsx`.

## The quote window in Safari (#432)

Measured in Safari's engine on a Mac, after a checked quote with an MOT comparison, as how far the control moved on the screen:

| Press | Desktop Safari | iPhone 15 | Chromium |
| --- | --- | --- | --- |
| "No VAT on this line" | 69 px | 532 px | 1 px or less |
| A VAT radio button | 0 px | 0 px | 0 px |

A press left the focus on the window's scroll area and not on the box. "Remove" moves the view in Safari's engine and in Chromium: the button goes and the focus moves to "Add a line" on purpose, so it is not changed here.

- Only the box changes: it tells `change()` that it was pressed, so the page keeps its place with or without the focus.
- Test: a case in `frontend/e2e/quote.spec.ts`, which runs in both engines: a press that moves no focus, with the focus in another field.
