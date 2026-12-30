# Plan: Browser tests on an old build (#431)

- `pnpm build` runs `next build` through `frontend/scripts/build.mts`, which records a fingerprint of the source files in `.next/source-hash`.
- Each Playwright config that serves the build runs `build.mts --check` first and stops with one line. The container tests build their own images, so they need no check.
- The fingerprint is of contents, not file times: CI, a restored cache or a change of branch can give files any time.
- Test: `frontend/build-stamp.test.ts`.
