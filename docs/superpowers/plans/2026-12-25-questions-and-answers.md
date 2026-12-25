# Questions and answers plan (issues #121 and #135)

**Goal:** an ordinary question goes straight through, and its answer is on the screen.

## Behaviour and tests

| Case | What happens | Test |
|---|---|---|
| "Do I need an email from the DVLA?" or a question about an insurance claim, with half-filled purchase details | It is sent | "does not hold up" in `consumerRightsIntent.test.ts` |
| A letter or a claim against the seller, with half-filled details | The page still asks for the rest | "asks for the rest of the details with" in the same file |
| A follow-up question on the chat page | The wait comes into view, then the start of the answer, even a long one | "a follow-up answer comes into view at 390 x 844" and "1440 x 900" in `home-workspace.spec.ts`, in Chromium and Safari |
| A question that needs a topic | The four buttons come into view, as before | "a follow-up that needs a choice brings the four buttons into view" |
| Someone leaves the page and comes back | The page does not jump | "coming back does not move the page" in `page.test.tsx` |
| A plate that DVLA does not know | "We could not find that number plate. Check it and try again." | `DvlaVesLookup_ReturnsVehicleWithOglLicenceAndSerializesNullError` in `McpToolsTests.cs` |

## Decisions

- The page moves once for the wait and once for the answer, not with each new word.
- The opening question's answer is at the top already, so it does not move the page.
- No new packages.

## Checks

`make check`, a fresh review, then `@codex review`.
