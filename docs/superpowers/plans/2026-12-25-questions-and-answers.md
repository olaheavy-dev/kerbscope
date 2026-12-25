# Questions and answers plan (issues #121 and #135)

**Goal:** an ordinary question goes straight through, and its answer is on the screen.

## Behaviour and tests

| Case | What happens | Test |
|---|---|---|
| "Do I need an email from the DVLA?" or a question about an insurance claim, with half-filled purchase details | It is sent | "does not hold up" in `consumerRightsIntent.test.ts` |
| A letter or a claim against the seller, with half-filled details | The page still asks for the rest | "asks for the rest of the details with" in the same file |
| A follow-up question on the chat page | The wait comes into view, then the start of the answer, even a long one | "a follow-up answer comes into view at 390 x 844" and "1440 x 900" in `home-workspace.spec.ts`, in Chromium and Safari |
| A question that needs a topic | The four buttons come into view, as before | "a follow-up that needs a choice brings the four buttons into view" |
| The same question runs again after a topic is chosen | The new wait comes into view too | "shows the wait again when a topic is chosen for the same question" in `page.test.tsx` |
| Someone leaves the page after the answer and comes back | The page does not jump | "shows the wait, then the answer, and coming back does not move the page" in `page.test.tsx` |
| Someone who asks for less motion changes the theme in Safari | Every colour changes at once. It took 783 ms, because short changes ran one after another down the page | "Active 40/60 Split stage renders cleanly" in `home-workspace.spec.ts`, in Safari, with no retry |
| A plate that DVLA does not know | "We could not find that number plate. Check it and try again." | `DvlaVesLookup_ReturnsVehicleWithOglLicenceAndSerializesNullError` in `McpToolsTests.cs` |

## Decisions

- The page moves once for the wait and once for the answer, not with each new word.
- The opening question's answer is at the top already, so it does not move the page.
- No new packages.

## Docs checked

- Next.js, [preserving UI state](https://nextjs.org/docs/app/guides/preserving-ui-state): a page is hidden when someone leaves it, and its effects run again on return. So the page remembers which answer it has shown.
- Playwright, [best practices](https://playwright.dev/docs/best-practices) and [`waitForTimeout`](https://playwright.dev/docs/api/class-page#page-wait-for-timeout): wait for something to appear, never for a fixed time. One older test used a fixed wait, and now waits for the next answer.

## Checks

`make check`, a fresh review, then `@codex review`.
