# Livelier cards in the chat (issue #514)

**What changes:** the quote and rights cards get the tour's drawing, an answer in words stands on a blue panel, and all limit messages have one look. The owner's choices and the pictures are in the [design notes](../../design-review/2026-review/lively-cards/NOTES.md).

## The quote card and the rights card

- The drawing shows only before there is a result. It is beside the words from 576 px of card width, and a band above them below that.
- The drawing reuses the tour's quote, dates, light and road. The marks on the road are plain, because they show no progress.

## An answer in words

- Only a completed answer without a card gets the panel. A refusal and an off-topic reply keep their form.
- An answer of 160 characters or fewer, on one line, is all in larger text.
- Of a longer answer, only the first sentence is larger. `splitLead` cuts only where the end of that sentence is certain. "e.g.", "s.75", "£1.50", a list, an open bracket or an open quotation mark stop it, and then the whole answer is in the usual size. No word is lost or moved.
- The API writes a source before its words, such as "CRA 2015 s.22 [OGL-3.0] (Title): ...". `partsOf` puts it in a small quiet line, so the large sentence is the first one of the text. When that sentence is longer than about 260 characters, nothing is large. `lead.test.ts` checks this with every passage in `backend/data/rag-seed`

## The limits

| Where | Too many in a short time | The limit for the day |
| --- | --- | --- |
| In the chat, and under the box for a number plate | The car at an amber light, with "Try again" | The parked car at night, without a button |
| In a window, or beside a form or a rating | One line with a clock | One line with a clock |

- `limits.ts` holds the API's words in two parts. A test reads the C# files, so a new or changed limit there makes it fail.
- A daily limit that DVLA gives comes as a fault of the service, and still shows the night.
- A reply that only says "no car check left" has no title, no "About" line and no "How Kerbscope worked this out", because nothing was checked.

## For later

The cards take nothing from the page around them, because #516 may show them in other assistants.

## Tests

- `lead.test.ts`: more than 1,500 made answers. `lively-cards.test.tsx`, `visitor-limits.test.tsx` and `ErrorBox.test.tsx`: the words and the forms.
- `e2e/lively-cards.spec.ts` and `e2e/limits.spec.ts`: 320, 360, 390, 768 and 1440 px, each with text of 100% and 200%, and pictures in light, dark and on a phone.
- Journeys: `journeys/limits.spec.ts` reaches a limit on the real API.
