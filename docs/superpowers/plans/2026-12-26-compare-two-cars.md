# Compare two cars (epic #151)

The owner approved the mock-up on 26 December 2026. Three steps, one pull request each.

1. **Choose the two cars (#152).** "Compare with another car" in the chat and "Compare" on the car page open one small form (`CompareForm.tsx`). The new page `/compare` shows both cars: picture, plate, name and main answer. It can also ask for both plates, and change one of them.
2. **Line up the checks (#153).** The same checks in the same order, with the most serious first. A check that is the same for both cars takes one line.
3. **Say how they differ (#154).** One sentence that code writes. It never says which car to buy.

## Decisions in step 1

- **The plates stay out of the address** until #61 is decided. The two cars live in this tab's memory (`lib/compare/pair.ts`), not in storage. So a reload clears the page, and the page says so.
- **Each car can fail on its own.** A car that was found stays, and is not asked for again.
- **"Compare" on the car page is short**, because a longer button pushed the main answer off a short screen. A screen reader hears "Compare with another car".

## Cases and tests

| Case | Test |
|---|---|
| Empty, the same car twice, not found, one of two found, leaving the page, made-up cars | `CompareForm.test.tsx` |
| Car page and chat to two cars, nothing in the address or storage, reload, changing a car, accessibility, very large text at 360 px | `e2e/compare.spec.ts` (Chromium and Safari) |
| From the browser to the API | `journeys/compare.spec.ts` |
| The page with no cars, light, dark and phone | `e2e/pages.spec.ts` |

## Docs checked

- React, [useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore): the snapshot must stay the same object until the data changes, and the server snapshot is used for the first load.
- Next.js, [cacheComponents](https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents): a page that the person leaves can be kept hidden with its state, and its effects are cleaned up. So the form stops its check then.

## Checks

`make check`, pictures at 390, 768 and 1440 px, a fresh review, then `@codex review`.
