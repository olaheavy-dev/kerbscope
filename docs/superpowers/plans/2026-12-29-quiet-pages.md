# The wrong address page and the error page (#386)

**Goal:** each of the two pages has one small royal blue picture of our logo's car in the beam, says what happened, and says what to do next.

**Design:** option B, "In the light", chosen on 29 December 2026. The home page gets no extra panel.

## What changes

- `BeamPictures.tsx` draws the two pictures in code: a "no through road" sign, and a warning triangle with an open bonnet. Their colours are tokens and are the same in light and dark.
- `Recovery.tsx` takes a picture in place of the model car and the "404 ERR" plate. The copy of `recovery-car.webp` in the site goes.
- The error page shows the approved words. The server's reference stays, only when it is a plain number, as in `console-lines.ts`.
- `error.tsx` lets the browser follow links to the home page. Next.js keeps the error on the screen when a link goes to the page that broke.
- `global-error.tsx`, which replaces a broken root layout, gets the name bar and still shows when the browser cannot say which colours the device uses.
- No new package. No change to the chat, the car window or the home page.

## Criteria and tests

| Criterion | Test |
| --- | --- |
| Each page has its own picture, hidden from a screen reader, and no "404 ERR" | `not-found.test.tsx`, `error-message.test.tsx` |
| The approved words and buttons | The same two files, and `e2e/recovery.spec.ts` |
| The error page needs no request | `e2e/recovery.spec.ts`: every request fails from the moment the page breaks |
| An error that also breaks the header, so the last error page shows | `e2e/recovery.spec.ts`, where the header fails too, and `global-error.test.tsx`, where the browser cannot say which colours the device uses |
| Both buttons, and the name in the header, lead back to a page that works | `e2e/recovery.spec.ts` |
| With no network, or when our server does not answer in 5 seconds, both buttons stay on our page and say so. The focus stays, and a second press does nothing | `error-message.test.tsx`, and `e2e/recovery.spec.ts`, which goes offline |
| The browser tab has the error page's title until the page works again | `e2e/recovery.spec.ts` |
| The wrong address page works with no scripts | `e2e/recovery.spec.ts` |
| No number plate and no error text, on the page or in a request | `e2e/recovery.spec.ts`, `error-message.test.tsx` |
| 44 px targets, 360 px, 200% text, forced colours, focus and no motion, on both pages | `e2e/recovery.spec.ts` |
| Contrast inside the pictures | `tokens.test.ts` |
| Light, dark and phone pictures | `e2e/pages.spec.ts` and `e2e/recovery.spec.ts` |
| A person goes from a wrong address to a checked car | `journeys/wrong-address.spec.ts` |

## Out of reach

Next.js serves its own plain page when the server itself fails before React starts. An app with only the App Router cannot replace it. Every page here is made at build time, so a person should rarely see it.
