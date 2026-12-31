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

Before the person leaves, the chat goes into this tab's own storage (`sessionStorage`), with what they wanted to save. No address holds a number plate.

**The chat belongs to one attempt to sign in.** It gets an id. The id goes with the request for a link or for Google, and comes back only at the end of that sign-in, after a `#` in the address, which a browser never sends to a server. The page takes it out of the address at once. The sign-in page has the id after a `#` too: the link in the chat puts it there. That page uses a chat only when its own address names it, so storage alone is never enough. A new load, Back and Forward keep the address. Only at the end of the sign-in does the chat come back, once:

| The person | The chat |
| --- | --- |
| Finishes the sign-in in this tab | Is there, and what they pressed Save for is saved |
| Opens the link in a new tab | Comes from the tab that waits, over a `BroadcastChannel`, which only pages of our own website can hear. Only the tab with the same id answers, so a second tab that waits keeps its own chat |
| Comes to any page of ours in another way | Is removed |
| Leaves before that page's code has started, and the sign-in page opens later | Is not used, and is removed there |
| Presses "Sign in" in the header of the sign-in page itself | Is removed: it can be the next person |
| Opens the sign-in page in a new tab (middle click, or with Ctrl or Command) | Does not wait. It stays open where it is |
| Asks for a second link, to another address, or for Google after a link | Is removed: it can be another person on a shared computer. A correction before the first link went out changes nothing |
| Was signed in when the chat was made, and another account signs in | Is removed |
| Asks for no link and does not press Google for 5 minutes | Is removed by a timer |
| Asked, but does not finish within 30 minutes of leaving the chat | Is removed by the same timer. A tab that the browser had stopped removes it when it runs again |

On a phone, a tab in the background can be asleep. Then the new tab shows the home page, signed in, and the person goes back to the car themselves. "Sign in" in the header keeps an open chat too, but nothing is saved then: the person did not press Save.

**What we cannot tell:** a person presses "Sign in", asks for nothing and leaves, and within 5 minutes somebody else signs in on that open page. For us that is one sign-in, so the chat comes back in the account of the second person.

**Is it safe to save without a second press?** Yes, apart from that case. The wish exists only when the person pressed "Sign in" in our own box. Another website cannot write our storage, speak on our channel or know the id, and cannot finish a sign-in here: a link works only with the cookie of the browser that asked for it. The save itself is a normal call from our page, which the server takes only from our own website.

## One browser, two people

A tab that stays open knows only the person it was drawn for. So the header gives each page a code for the account: an HMAC of the account's id with our cookie secret. It is not the id or the email address, and nobody can make those from it.

1. **Each call about saved things sends the code.** Our web server compares it with who is signed in now. If they differ, it answers 412, before it asks for a token, and nothing reaches the API.
2. **The page then shows nothing more and loads again** for whoever is signed in. A page from before anybody signed in keeps its chat. It shows the account in the header and asks the person to press again.
3. **Signing out tells the other tabs of this browser,** and they load again too.
4. **A person who comes back to a tab, or presses Back:** the page asks our server who is signed in (`/api/auth/account`, which never asks Neon). After Back it shows nothing until it knows.

The ticks of the viewing checklist are not part of an account. They stay in the browser after a sign-out, as the page says, and the next person sees them if they check the same car. The owner chose this on 31 December 2026: "Keep the ticks (Recommended)".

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
| Whose page it is | `lib/saved/person.ts`, `components/account/AccountWatch.tsx` |
| Buttons, notice and My cars | `components/saved/` |

Nothing in `lib/saved/` draws anything, so the MCP server can offer the same features later with the same rules.

## Choices

| Point | Choice |
| --- | --- |
| A press on "Saved" | Shows the notice again. It never deletes |
| A car that was deleted in My cars | Its button in the chat says "Save car" again, and its answers can be saved again |
| Delete | Asks in the card itself, in the same space, so nothing moves. Escape cancels the question, and the window stays. Then the focus goes to the next car or conversation |
| "Saved" for a conversation | Words and no button, because there is nothing more to press. "View in My cars" stands beside it |
| More cars than the list shows | "My cars (50+)" |
| Deleting one conversation | All its answers go, also those about other cars or no car. The question says: "This deletes every answer in it, including any that are not about this car." For the general answers: "This deletes every answer in it, including any about a car." |
| An MOT that has ended since the save | "MOT ended on ...", in the colour of a warning, and "Ask for a new MOT before you buy" in place of the saved answer. Only three saved answers stay, because they are more serious: the mileage, the faults and a recall |
| A car that only has a conversation | An outline and not a picture, because we did not save what it looks like |
| "Check again" | Shows today's records in the chat. The saved record changes only when the person presses "Save car" there |
| Room in the header | "My cars" has its words from 390 to 639 px and from 768 px. Elsewhere it is its icon with a name, and "Check a car" beside an account shows from 1280 px |
| Our server's own check at each save | It is part of the save, so it is free for a car in our memory. It counts as one car check when the car has to be looked up again |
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
| An old tab, a waiting chat and everything saved: the first person, sign out, the next person | `e2e/saved.spec.ts`, "one browser, two people", and `lib/saved/person.test.ts`, `lib/saved/comeBack.test.ts` |
| A save counts as a car check only with a new lookup | `VisitorCarCheckTests.cs` |
| Nothing about a person in a log | `e2e/saved.spec.ts` |
