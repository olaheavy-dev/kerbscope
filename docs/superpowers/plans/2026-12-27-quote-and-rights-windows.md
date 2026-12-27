# The quote and rights checks in a large window (issue #299)

**What people see:** "Garage quote" and "My rights" each give a short card in the chat. Its button opens the form in a large window, with the form on the left and the answer on the right. When the window closes, the card shows the result in short. The pages `/quote` and `/rights` are gone, and their addresses open the card.

## Rules

1. What a person typed stays when the window closes. The button then says "Go on with the quote" or "Go on with the questions".
2. A card says the answer in the same words as the window. A changed line or answer takes the old result off both.
3. "View details", "Message the garage" and "Write the letter" open the window at that part, and the focus goes there.
4. The card says "Looks like an MOT item", with a count, and counts the lines that match partly, are not clear or were not compared. It never says that a line was on the last MOT.
5. The menu opens a new card and keeps the conversation. From another page, `/#quote` and `/#rights` do the same, once.
6. A private sale still gets no letter.
7. The short card never says more than the window. It says "Who to ask", not who must pay. It names the sections for what it says, and it shows the time limit for court, a longer time after a repair, and a difference that may only be rounding.
8. A check that is still running, or that failed, shows on the card, because the window can be closed by then. "Message the garage" comes once the last MOT is read.

## Everything the two pages did

| On the page                                                                     | Now                                                              |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Type in lines, discounts, VAT and a total                                       | The same form, in the window                                     |
| Number plate, and each line next to the last MOT                                | The same, and filled in when the chat has a car                  |
| Message to the garage, copied only after a yes                                  | The same, also from "Message the garage" on the card             |
| "VAT on a garage quote", with three GOV.UK links                                | In the window: open at first, closed below a result              |
| "We cannot tell you if a price is fair", and why                                | On the card                                                      |
| Four rights questions, and the answer                                           | The same form, in the window                                     |
| The three time limits, the words of the law, the limits of the rules, free help | In the window, before an answer too                              |
| Letter to the dealer or finance company, copied only after a yes                | The same, also from "Write the letter" on the card               |
| The two pictures at the top of the pages                                        | Removed. The originals stay in `docs/design-review/2026-review/` |
| A page title and description for search engines                                 | Removed with the pages. Guides (#297) are the pages for search   |

## Tests

`page.test.tsx` (cards, windows, addresses, focus, two cards apart), `QuoteTool.test.tsx`, `RightsTool.test.tsx` and `RightsLetter.test.tsx` (the forms), `e2e/quote.spec.ts`, `e2e/rights.spec.ts` and `e2e/home-workspace.spec.ts` (every width, large text, access checks, Esc and Back), pictures of both cards in `e2e/pages.spec.ts`, and the journeys.

## Docs checked

- [The dialog element on MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog): `showModal()` keeps the focus inside, and Esc closes it.
- [redirects in Next.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/redirects): the old addresses, not permanent, so a browser does not keep them for good.
- [Link's onNavigate in Next.js](https://nextjs.org/docs/app/api-reference/components/link#onnavigate): the menu opens a card without a new page when the chat is already there.
