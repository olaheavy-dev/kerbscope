# Answer first car page plan (issue #111)

**Goal:** the car page answers "Should I buy it?" in one sentence, then shows why.

**Design:** the owner looked at a clickable mock-up on 24 December 2026 and said it "looks okay". The owner checks the final wording before the first merge.

## Rules

- Code picks the answer. No AI call, no new package.
- A check that did not run never counts as good.
- Yellow stays for the number plate only (locked design rule), so the "worth a look" answer uses the warning colour, not the mock-up's yellow.
- Colours come from `tokens.css`.
- Dates read "14 March 2026".

## The answer

`frontend/src/lib/vehicles/buyerAnswer.ts` exports `buyerAnswer(audit, today)`, which returns `{ tone, headline, reasons }`. The first rule that fits gives the headline. Every other finding still appears under it.

| Order | When | Headline | Tone |
|---|---|---|---|
| 1 | The mileage went down | Walk away unless the seller can explain the mileage | danger |
| 2 | The latest MOT is a fail, or lists a dangerous or major fault | Do not buy it until the MOT faults are fixed | danger |
| 3 | The MOT is not valid or has run out | Ask for a new MOT before you buy | danger |
| 4 | The MOT history could not be read | We cannot answer yet, because the MOT history could not be checked | neutral |
| 5 | The latest MOT result or status is unknown, or DVLA shows a newer MOT that we could not read | We cannot answer yet, because the MOT record is not complete | neutral |
| 6 | The latest MOT has minor or advisory items | Worth a look, but ask about N things from the last MOT | attention |
| 7 | DVLA has it marked for export | Worth a look, but ask why it is marked for export | attention |
| 8 | DVLA says the MOT is not valid, but DVSA has a newer pass | Worth a look, but check the MOT record first | attention |
| 9 | Not taxed, off the road (SORN), or does not meet ULEZ | Worth a look, but check the running costs | attention |
| 10 | Any other check is unknown | Nothing worrying found, but we could not check everything | neutral |
| 11 | Every check ran and found nothing | Nothing worrying on its records | clear |

- A mileage drop can be clocking, a changed dial or a typing mistake. The reason line says so.
- Items marked PRS were put right during the test, so they do not count.
- The home page shows the same headline and reasons.
- It reuses `motProblem`, `resolveMileageStatus` and `resolveUlezStatus`, so the home page and this page cannot disagree about a check.

## Pull request 1: the answer

- `buyerAnswer.ts` with `buyerAnswer.test.ts`: one test for each row, one for two rows at once (order), one for each unknown check, and the PRS case.
- `dates.ts` with `formatDate(iso)`, and a test for a missing and a malformed date.
- `BuyerAnswer.tsx` replaces the title row's pill, `CaseFileWarnings` and `CaseFileFindings`.
- Plain labels replace "Durable Vehicle Case File", "JEV odometer progression", "DVSA MOT history ledger", "3/4 Hero" and "live-production".
- "What we did not check" is always shown: finance, stolen or written off, and how the car drives.

## Pull request 2: the faults

- `FaultCards.tsx`: one card for each item on the latest MOT, numbered like its pin. Opening a card selects the pin, and tapping a pin opens the card.
- Severity meanings come from [GOV.UK, "Getting an MOT"](https://www.gov.uk/getting-an-mot/after-the-test), with the link on the page.
- "Seen before" appears only when an earlier test, on another day, has the same wording. It says "Also recorded on 11 March 2025" and never "not repaired".
- The car stays in view beside the cards from 900 px. Below that it sits above them and scrolls away, and each card has a "See it on the car" link. It does not stick when the screen is under 640 px high.

## Pull request 3: the rest

- Questions for the seller, with a copy button.
- MOT history, mileage chart, car details and "How we checked this", closed until opened.
- The assistant comes last, with plain labels.

## Checks for each pull request

- Screen sizes: 360, 390, 768, 820, 844 x 390, 1024, 1440 and 1920 px, light and dark. No sideways scrolling, and buttons at least 44 px.
- Accessibility checks with axe, and by keyboard.
- Loading, not found, server fault, no MOT history, one test, and a car with no faults.
- Reduced motion turns every animation off.
- Safari's and Firefox's engines, if the Playwright image already has them. Otherwise the pull request says "not tested".
