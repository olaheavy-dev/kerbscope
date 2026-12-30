# Four more guides, and the list of five (#293, #294, #295 and #296)

**Goal:** a person who buys or owns a car finds a short answer to four more questions, with an official source for each fact, and goes on to the real tool.

The layout is Direction A of the [mock-ups](../../design-review/2026-review/guides/NOTES.md), as in the [first guide](2026-12-29-guide-mot-results.md). The owner chose the draft words: "Build all four". They are in [one folder](../../design-review/2026-review/guides/words/), with the sentence of the source for each fact.

## What we build

| Guide | Address | Its drawing | How it ends |
| --- | --- | --- | --- |
| How to read a used car's MOT history (#293) | `/guides/how-to-read-a-used-cars-mot-history` | A mileage line with the four things on it. Each number is on a card | A button to the home page, "Check a car" |
| What to check when you view a used car (#294) | `/guides/what-to-check-when-you-view-a-used-car` | A car from the side with five places to look, and the four stops of the visit as links | A button to the home page, "Check a car" |
| Can I return a faulty car? (#295) | `/guides/can-i-return-a-faulty-car` | Dealer or private seller, then the three stages for a dealer. A private sale never reaches them | A button for the empty rights check |
| Is my garage bill right? (#296) | `/guides/is-my-garage-bill-right` | A quote with four marks, and the MOT item that its job repairs | A button for the empty quote check |

- **The list:** two groups, as in the design. "Before you buy" goes in the order of a purchase: what a result means, how to read all of them, then the visit. "After you buy" has the faulty car and the garage bill.
- **Shared parts:** `GuideParts.tsx` holds the frame, the short answer, the cards, the fact list and the box at the end. The first guide uses them too, and looks the same as before.
- **Drawings:** our own SVG and page elements, in the site's colours. Each one has a name that says all of it in words. The two that show data say "An example, not a real car".
- **No info buttons:** nothing in these words is an extra detail that a person can do without.
- **Traces:** the paths come from the list of guides, so a new guide cannot be forgotten.

## Tests

| Criterion | Test |
| --- | --- |
| The words are the approved ones, in their order | `guideWords.test.tsx`, which reads them from the folder of words |
| Each fact has its source in the same card, with the section and the date | `guideWords.test.tsx` |
| The drawing has words, and no made-up car is on a page | `guideWords.test.tsx` |
| The list has the five guides that exist, in order | `guides.test.tsx` |
| No sideways scroll from 360 to 1920 px, also at 200% text, and 44 px targets | `e2e/guides.spec.ts`, in Chromium and in Safari's engine |
| axe and pictures at 390, 768 and 1440 px, in light and dark | `e2e/guides.spec.ts` and `e2e/pages.spec.ts` |
| Each guide ends in the real tool | `journeys/guides.spec.ts`, with the made-up cars MK15 CLI and YP17 KRI for the two that lead to the car check |

## Changed from the issues

- The issues ask for a tool that is set up with a sample car. The owner's later rule keeps made-up cars out of public pages, so a guide leads to the home page, or to an empty form.
- The first plan had a number plate box in two of the guides. On 30 December 2026 the owner decided against a second box: a guide ends with a button. The top of each file of words names the sentences that changed.
- Each guide has its own branch and pull request: #293 with the shared parts, then #294, #296 and #295. #295 waits for the owner, because its legal wording needs changes that only the owner can approve. The list shows the guides that exist.
- The label of each drawing is new text. The owner has not read it yet.
