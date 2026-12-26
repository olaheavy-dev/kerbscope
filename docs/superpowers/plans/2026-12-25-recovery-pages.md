# Not found, error and loading pages (issue #196)

**Goal:** when something goes wrong, the driver knows what happened and what to do next.

The owner approved [Direction A](../../design-review/2026-review/recovery/NOTES.md).

## What changes

- **Wrong address, a page that broke, and a car that we could not check** share one look: the car on a kerb, what happened, and one main button.
- **The car page can try again.** Until now the person had to load the page again. The button shows only when a second try can help, so not for a wrong number plate.
- **While a car loads,** shapes stand where the name, the answer, the car and the faults will be. The header, the footer and the way back are there from the start.

## Not taken from the mock-up

- **The reference "KS-2026-9A4F":** we have no such number. The page shows the server's own reference, and only when there is one.
- **"Check any UK number plate":** the demo has made-up cars only.
- **The empty "My cars" page:** there is no "My cars" page until saving a car is built (#160).

## Cases and tests

| Case | Test |
|---|---|
| Wrong address, wrong plate, records that do not arrive: words, axe, a small phone with large text | `e2e/recovery.spec.ts` |
| Loading, with less motion | the same file |
| Try again, and the focus | "gets the records again" in `case-file.test.tsx` |
| A page that broke: reference, no technical message, both buttons, our fonts | `error-message.test.tsx` and `ThemeToggle.test.tsx`. No browser test can break the built app, so the reviewer broke a copy and looked at both pages |
| From the browser to the API | "a plate that nobody has leads back" and "a wrong address" in `journeys/features.spec.ts` |

## Docs checked

- [`error.js`](https://nextjs.org/docs/app/api-reference/file-conventions/error) and [`not-found.js`](https://nextjs.org/docs/app/api-reference/file-conventions/not-found), Next.js 16
- [`<Suspense>`](https://react.dev/reference/react/Suspense), React 19

## Checks

`make check`, a fresh review, then `@codex review`.
