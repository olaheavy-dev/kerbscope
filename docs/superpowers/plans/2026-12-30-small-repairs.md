# Plan: four small repairs

One branch, `fix/small-repairs-431`, one commit for each issue. No words on a page change.

## Browser tests on an old build (#431)

- `pnpm build` runs `next build` through `frontend/scripts/build.mts`, which records a fingerprint of the source files in `.next/source-hash`.
- Each Playwright config that serves the build runs `build.mts --check` first and stops with one line. The container tests build their own images, so they need no check.
- The fingerprint is of contents, not file times: CI, a restored cache or a change of branch can give files any time.
- Test: `frontend/build-stamp.test.ts`.

## An engine leak at the rear of the car (#459)

- Where the engine would take the mark to the front and the text says "rear of vehicle", "rear of the car" or "rear of underside", the mark goes under the middle with the note that is there already.
- Test: a case in `frontend/src/components/car3d/places.test.ts`.

## The focus when the 3D drawing fails (#442)

- "Try 3D again" takes the focus when the drawing or any button under it had it, and never from elsewhere.
- Test: `frontend/src/components/car3d/PartComparison.test.tsx`.

## The quote window in Safari (#432)

- Measure first in Safari's engine that a pressed control gets no focus and that the page jumps. Change code only if it does.
- If it does: keep the place of the pressed control. Test: a browser test in `playwright.safari.config.ts`.
