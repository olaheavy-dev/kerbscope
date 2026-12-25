# Garage quote in the chat, step 2 (issues #191 and #194)

**Goal:** a person checks a garage quote without leaving the conversation.

This is step 2 of the approved chat plan ([step 1](2026-12-25-chat-home.md)). The full quote page stays, with the same checks.

## What changes

- **`QuoteTool`** is the quote form, its results and the message to the garage. It was the body of `QuoteChecker`. The page and the chat both use it, so they cannot differ.
- **In the chat**, "Garage quote", "Check a garage quote" and an answer that needs quote details open the form as a card. The chat's car is already filled in. The person can change it or take it out.
- **"Write a letter"** asks who the letter is for. "The garage" opens the quote form, because the message is made from the checked lines.
- **Every id and radio group is the form's own**, because a conversation can hold more than one quote.

Nothing is left out: VAT choices, lines with no VAT, discounts, the VAT amount, the MOT match, unclear lines, the VAT help (closed until pressed), and the box to tick before a message can be copied.

## Cases and tests

| Case                                                                     | Test                                                                                           |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| The sums, the MOT match and the message appear in the chat               | "checks a garage quote in the chat, with the car already filled in" in `src/app/page.test.tsx` |
| Two quotes in one conversation                                           | "keeps two quotes apart, and opens one from the letter button" in the same file                |
| An answer or a topic that needs quote details                            | "opens the right tool when the answer is", "sends a topic that needs details"                  |
| Everything the form did before                                           | `src/app/quote/quote.test.tsx`, with no change                                                 |
| A result or an answer that arrives while the person types somewhere else | "moves to a quote's result, but not while", "stays with a form that the person fills in"       |
| "Start again", or leaving the page, during a check                       | "stops a quote check when the person starts again", "says that a quote check stopped"          |
| Each quote has a number and its own car                                  | "numbers the quotes, and each one keeps its own car"                                           |
| Fields stay clear of the two bars                                        | "going back up a quote with the keyboard" in `e2e/home-workspace.spec.ts`                      |
| 360 to 1440 px, text at 200%, 44 px targets, contrast                    | `e2e/home-workspace.spec.ts`, also in Safari's engine                                          |
| The whole journey with a made-up car                                     | "chat: a garage quote is checked in the conversation" in `journeys/features.spec.ts`           |

## Docs checked

- [`useId`](https://react.dev/reference/react/useId), React 19: ids that stay different when one component is on the page twice
- [Radio groups](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/radio#defining_a_radio_group), MDN: radio buttons with the same name are one group
- [Labels or instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html), WCAG 2.2

## Checks

`make check`, a fresh review, then `@codex review`.
