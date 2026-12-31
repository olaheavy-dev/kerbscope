# Save and My cars, switched off

**Goal:** a person can save a car or a conversation in the chat, and find it again in My cars. It is part 3 of step 5 of [the accounts plan](2026-12-30-accounts.md) and issue #586. The calls are in [saved car details](2026-12-31-saved-car-details.md). It stays off with sign-in, until step 7.

**Chosen by the owner from pictures, 31 December 2026:** "A: Beside the car (Recommended)", "A: Link in the header (Recommended)", "A: No saved cars yet (Recommended)" and "Yes, save both (Recommended)" for the colour and the body shape.

## How it works

1. **Our short answer is never the browser's.** The browser sends only the number plate. Our web server asks the API for its check of the car, works out the answer with `buyerAnswer.ts`, and sends the code. Whatever else the browser sent is dropped.
2. **401 means "signed out", and nothing else.** With no session our web server says it itself. When the API refuses a token that we sent, the page hears 503, because the person is still signed in. The kept token is dropped, so the next try gets a new one.
3. **With sign-in off** the calls about saved cars answer 404, as before, and no page has a part of this.
4. **A conversation** gets one id in the browser. Save sends the seals that are not saved yet, at most 10 and 60,000 bytes in a call. An answer that the page made itself has no seal. The page names those beside the button.
5. **Not signed in:** Save opens a small box, and "Sign in" goes to the sign-in page. See the next part.
6. **My cars** is in the header of every page while a person is signed in. It is a large window, and a saved car opens in a second one over it. So Back, Escape and Close go one level up, as everywhere else.

## Coming back after sign-in

Before the person leaves, the chat goes into this tab's own storage (`sessionStorage`), with what they wanted to save. It is read once, then removed, and it counts for 30 minutes. No address holds a number plate.

An email link usually opens in a **new tab**, which cannot read that storage. So the tab that waits on the sign-in page offers the chat to the new one, over a `BroadcastChannel`, which only pages of our own website can hear. The new tab says that it took it, and the first tab removes its copy. On a phone, a tab in the background can be asleep. Then the new tab shows the home page, signed in, and the person goes back to the car themselves.

"Sign in" in the header does the same for a chat that is open, but nothing is saved then: the person did not press Save.

**Is it safe to save without a second press?** Yes. The wish exists only when the person pressed "Sign in" in our own box. Another website cannot write our storage or speak on our channel, and cannot finish a sign-in here: a link works only with the cookie of the browser that asked for it. The save itself is a normal call from our page, which the server takes only from our own website.

## Where it is

| Part | File in `frontend/src/` |
| --- | --- |
| Our short answer, both ways | `lib/saved/shortAnswer.ts` |
| The save of a car on our web server | `lib/saved/saveCar.ts`, `app/api/[...path]/route.ts` |
| The calls, and what a refusal means | `lib/saved/calls.ts` |
| Which answers go in which call, and what is not included | `lib/saved/conversation.ts` |
| What a card says | `lib/saved/cards.ts` |
| A saved answer, fact by fact, with plain dates | `lib/saved/savedWords.ts` |
| Every new sentence | `lib/saved/words.ts` |
| Coming back | `lib/saved/comeBack.ts` |
| Buttons, notice and My cars | `components/saved/` |

Nothing in `lib/saved/` draws anything, so the MCP server can offer the same features later with the same rules.

## Choices

| Point | Choice |
| --- | --- |
| A press on "Saved" | Shows the notice again. It never deletes |
| A car that was deleted in My cars | Its button in the chat says "Save car" again, and its answers can be saved again |
| Delete | Asks in the card itself, in the same space, so nothing moves. Then the focus goes to the next car |
| Deleting one conversation | Its answers go from every car, so the question says so |
| An MOT that has ended since the save | "MOT ended on ...", in the colour of a warning |
| A car that only has a conversation | An outline and not a picture, because we did not save what it looks like |
| "Check again" | Shows today's records in the chat. The saved record changes only when the person presses "Save car" there |
| Room in the header | "My cars" has its words from 390 to 639 px and from 1024 px. Elsewhere it is its icon with a name, and "Check a car" beside an account shows from 1280 px |
| Our server's own check at each save | It counts as one of the car checks that a visitor has in a day |
| What a person typed in a form in the chat | It is not kept over a sign-in, only the questions and answers are |
| `delete-no-car` and `delete-all` | No page calls them, so our web server still refuses them |

## Tests

| Criterion | Test |
| --- | --- |
| Save, sign in, come back, in the same tab and in a new one | `journeys/accounts.spec.ts`, YP17 KRI |
| Open, check again, delete a car, delete a conversation | `journeys/accounts.spec.ts`, LD21 VWI and MK15 CLI |
| Each state with its pictures, 360, 390, 768 and 1280 px, light and dark | `e2e/saved.spec.ts` |
| The header stays on one row, from 320 px | `e2e/sign-in.spec.ts` |
| What has no seal is named | `lib/saved/conversation.test.ts`, `e2e/saved.spec.ts` |
| With sign-in off, no page changes | `e2e/sign-in.spec.ts`, `components/saved/chatSaving.test.tsx`, and every picture that was there |
| A short answer from a browser is dropped | `lib/saved/saveCar.test.ts`, `e2e/saved.spec.ts` |
| Another website cannot save or delete | `app/api/[...path]/route.test.ts`, `e2e/saved.spec.ts` |
| Nothing about a person in a log | `e2e/saved.spec.ts` |
