# The approved look for the garage quote page (issue #191)

**Goal:** a driver sees what the last MOT says about each line right where they typed it, with the sums beside it.

The owner approved [Direction A](../../design-review/2026-review/garage-quote/NOTES.md), the lines on the left and the sums on the right. The page already had that shape. This adds the rest.

## What changes

- **Each line is a small box, with its MOT answer under it:** the label, what it means, and the item from the record.
- **"Your quote and the last MOT"** beside the sums is now short: the date, how many lines got each answer, a button to the lines, and the items that no line is about.
- **The car shows under the number plate**, so a wrong plate is easy to see.
- **The picture** from the mock-up is beside the heading, and small on a phone.
- The quote card in the chat gets the same lines, because both use `QuoteTool`.

## Not taken from the mock-up

- **"Not on last MOT: ask why this is needed now", in amber:** the comparison reads words only, so it can miss. The page keeps "No match found" with no warning colour.
- **A green tick on a match:** it could look like "this work is right". A match has a neutral record icon.
- **"Keep" buttons:** they did nothing that the ticks under "Ask the garage" do not do.
- **One "Garage charges 20% VAT" tick:** the page already has the three ways that a quote can show VAT, lines with no VAT, and discounts.
- **Sums that change while typing:** the check stays a button, so that a half typed quote is never called wrong.

## Cases and tests

| Case | Test |
|---|---|
| Each answer under its own line, and none under a discount | "shows which lines the last MOT recorded" in `quote.test.tsx` |
| The count of each answer, and the way back to the lines | the same test, and `e2e/quote.spec.ts` |
| Nothing recorded, no tests, a history that could not be read | "still compares the lines" and "says why there is nothing to compare" |
| Work, discount, work: each answer under its own line | the first test above |
| After any edit the answers go, and the car goes only with its plate | "takes the answers away after" in `quote.test.tsx` |
| 360, 768, 1024 and 1440 px, and very large text on a phone | "every answer can be read" in `e2e/quote.spec.ts` |
| The field that a person types in does not jump when the answers go | "stays where it is" in `e2e/quote.spec.ts` |
| Light, dark and a phone: no sideways scroll, axe, 44 px | `e2e/quote.spec.ts` |
| Made-up car, from the browser to the API | "garage quote: each line is compared" in `journeys/features.spec.ts` |

## Docs checked

- [`<fieldset>` and `<legend>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/fieldset): a screen reader reads the answer inside its line's group
- [`next/image`](https://nextjs.org/docs/app/api-reference/components/image), Next.js 16

## Checks

`make check`, a fresh review, then `@codex review`.
