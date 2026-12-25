# Rights and the letter in the chat, step 3 (issue #194)

**Goal:** a person who bought a faulty car sees their rights and writes a letter without leaving the conversation.

This is the last step of the approved chat plan ([step 1](2026-12-25-chat-home.md), [step 2](2026-12-25-chat-quote.md)). The full rights page stays, with the same words, law and checks.

## What changes

- **`RightsTool`** is the four questions, the answer, the letter, the time limits, and the notes with free help. It was the body of `RightsChecker`. The page and the chat both use it, so they cannot differ.
- **In the chat**, "My rights", "I bought it and it has a fault", an answer that needs purchase details, and "Write a letter" then "The dealer or finance company" open it as a card. The letter starts with the chat's car.
- **Before a check**, the card shows only the questions, so the conversation stays short. **After a check**, it shows everything that the page shows, also for a private sale. The notes and the free help show even when the check fails or a date is refused.
- **Each card has its own ids and answers**, and follows the rules from step 2: the page does not move while the person types somewhere else, and leaving stops a check.

No law, date or letter wording changes, with one exception: "This page gives general information" is now "This is general information", because the chat shows it too.

## Cases and tests

| Case                                                                    | Test                                                                                   |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| The answer, the limits, the notes and the letter all appear in the chat | "checks a buyer's rights and starts the letter in the chat" in `src/app/page.test.tsx` |
| A private sale                                                          | "warns about a private sale in the chat too" in the same file                          |
| Leaving during a check, and typing somewhere else when it ends          | "stops a rights check when the person leaves"                                          |
| Two checks in one conversation                                          | "keeps two rights checks apart"                                                        |
| Everything the page did before                                          | `src/app/rights/rights.test.tsx` and `letter.test.tsx`, with no change                 |
| 360 to 1440 px, text at 200%, 44 px targets, contrast                   | `e2e/home-workspace.spec.ts`, also in Safari's engine                                  |
| The whole journey with a made-up car                                    | "chat: rights and the letter, in the conversation" in `journeys/features.spec.ts`      |

## Docs checked

- [`useId`](https://react.dev/reference/react/useId), React 19
- [`<Activity>`](https://react.dev/reference/react/Activity), React 19: effects are cleaned up when the page is hidden, so a check stops there
- [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), WCAG 2.2

## Checks

`make check`, a fresh review, then `@codex review`.
