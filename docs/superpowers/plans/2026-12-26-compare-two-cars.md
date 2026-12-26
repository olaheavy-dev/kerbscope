# Compare two cars (epic #151)

The owner approved the mock-up on 26 December 2026. Three steps, one pull request each.

1. **Choose the two cars (#152).** "Compare with another car" in the chat and "Compare" on the car page open one small form (`CompareForm.tsx`). The new page `/compare` shows both cars: picture, plate, name and main answer. It can also ask for both plates, and change one of them.
2. **Line up the checks (#153).** The same checks in the same order, with the most serious first. A check that is the same for both cars takes one line.
3. **Say how they differ (#154).** A short text that code writes. It never says which car to buy.

## Decisions in step 1

- **The plates stay out of the address** until #61 is decided. The two cars live in this tab's memory (`lib/compare/pair.ts`), not in storage. So a reload clears the page, and the page says so.
- **Each car can fail on its own.** A car that was found stays, and is not asked for again.
- **"Compare" on the car page is short**, because a longer button pushed the main answer off a short screen. A screen reader hears "Compare with another car".

## Decisions in step 2

- **The words come from the report card** (`carRows` in `lib/reportCard/card.ts`), so the two pages never disagree about a car. The faults keep the tester's words. The mock-up had shorter ones, written by hand, and code cannot shorten them safely.
- **Order:** a problem first, then something to ask or pay for, then not known, then good. The usual order stays inside each group.
- **One line for both cars** only for tax and ULEZ, and only when both cars have the same known result. The tax line leaves out each car's date, because the tax does not pass to the buyer.
- **A failed test has its own row** when either car has one. The other car then says why it has none, or that we could not read its tests.

## Decisions in step 3

- **A serious problem takes the place of good and neutral facts**, so "4 years newer" never softens it. Serious is a drop in the mileage, a failed or expired MOT, or a serious fault. Costs (tax and ULEZ) and a year that is not known then stay in the checks below.
- **Every other problem and unknown is said**, for either car. So the text can be more than one line, although the issue asked for one.
- **Otherwise:** age and miles, then the last MOT, then what is not known, failed tests, export, tax and ULEZ.
- **Miles are compared only when both cars' mileage could be checked** and no newer MOT is unread. Readings more than 3 months apart say so (our default, easy to change).
- **One year apart gives the two years**, because "1 year newer" can be one month.
- **The cars are named by model**, or by plate when the models are the same or not known.

## Cases and tests

| Case | Test |
|---|---|
| Empty, the same car twice, not found, one of two found, leaving the page, made-up cars | `CompareForm.test.tsx` |
| Car page and chat to two cars, nothing in the address or storage, reload, changing a car, accessibility, very large text at 360 px | `e2e/compare.spec.ts` (Chromium and Safari) |
| From the browser to the API | `journeys/compare.spec.ts` |
| Order, shared lines, not known, no tests, failed tests, export, names | `lib/compare/checks.test.ts` |
| The text on how they differ, one case for each rule | `lib/compare/difference.test.ts` |
| The page with no cars, light, dark and phone | `e2e/pages.spec.ts` |

## Docs checked

- React, [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore): the snapshot must stay the same object until the data changes, and the server snapshot is used for the first load.
- MDN, [container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries): supported from Safari 16.0 and Chrome 105, below our oldest browsers. The columns follow the width and the letter size of the page.
- Next.js, [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents): a page that the person leaves can be kept hidden with its state, and its effects are cleaned up. So the form stops its check then.

## Checks

`make check`, pictures at 390, 768 and 1440 px, a fresh review, then `@codex review`.
