# Say each thing once (#373)

**Goal:** the MOT answer, the car window and the rights window say each thing once, so a first-time visitor finds the point without reading the same words again.

**Starts from:** `feat/clear-words` (#392), and keeps its wording.

**Rules that stay:** the facts, the figures, the tester's words and the law's words do not change. Only where they stand, and how our own sentences around them read. A new sentence never claims more than the code checked. Info buttons are a later piece (#374).

## What changes

1. **MOT answer.** The API adds a `card` to an answer about a car: a car, lines (id, tone, title, text, MOT items) and one source line. The page draws it with an icon for each line. The AI still reads and chooses the same sentences (`AnswerFacts`), so its paid checks stay valid.
2. **Car window.** Each MOT fault stands in full once, under "On the last MOT". The questions and the price talk use its short name.
3. **Viewing checklist.** The insurance check stays in view. The other checks for any car start closed.
4. **Rights window.** After an answer the form becomes one line with "Change my answers". What a card provider may owe is one closed row. For a debit card, a bank transfer, cash or a loan, the row starts open. The letter form opens from a button.
5. **Home page.** One shorter line under the heading.

## Acceptance criteria and their tests

| Criterion | Test |
| --- | --- |
| No raw record lines, dates in words, facts and figures unchanged | `AnswerCardsTests`: each line, and each choice of facts for every sample car |
| The card says what the records say, no less and no more, in the right colour, for every fact that the harness can make | `AnswerCardsMatchSummaryTests` (see "How that test is proved") |
| Each source once, with the sample or test note | `AnswerCardsTests.EachSourceStandsOnce` and the same loop |
| Each MOT fault in full once in the car window | `say-it-once.spec.ts` (journey) over every sample car |
| Always visible: the answer, "do not drive", private sale limits, "not checked", prices, sources with dates, the sample note | `say-it-once.spec.ts`, `RightsTool.test.tsx` |
| The insurance check is in view and the other checks start closed | `ViewingChecklist.test.tsx` |
| Rights: one line after an answer, closed card row, letter on request | `RightsTool.test.tsx`, `rights.spec.ts` |
| The law's words do not change | `rights.test.ts`: the same set of sentences for each case |
| Closed rows: keyboard, 44 px, 360 px, 200% text | `say-it-once.spec.ts` |
| Green only for "checked and good" | `AnswerCardsTests` tones, `greenStates.test.tsx` |
| Empty and error states keep their words | `AnswerCardsTests`, and the present tests of each window |
| Home page line | `page.test.tsx` |

## Decided for the cases that were not drawn

- **Facts that share a line** do so only when both are in the answer, because the AI may leave out an ordinary fact. Tax and ULEZ share one only when both are good.
- **A failed MOT, no MOT, or a history that was not read** each have their own title. Only a passed test with a date that has not run out is green.
- **A grade that is not a known one** stands beside its item, as the record writes it. No grade says "Not graded", as in the car window. The same words twice in one test count as two items ("Recorded twice in this test."). A fail and its retest on one day count once.
- **A dangerous or major grade** stands out in the MOT answer, by colour and weight. The price talk writes the grade as a word.
- **DVLA's "Valid"** names its source: "DVLA says that the MOT is valid until (date)." It is left out only when a passed test gives the same last day.
- **A line is green only when every fact on it is good.** The tax line is not green when DVSA's last test is not a pass, or when DVLA's date has passed.
- **Items of mixed grades or dates** each say their own grade and date. A cut list says how many are not shown, as today.
- **An answer from an API with no card** (during a deploy) shows today's sentences. Answers are not stored, so no old answer can show in the new form.
- **HP and PCP:** the sentences about the finance company stay open, because it is who the person writes to.
- **Debit card, bank transfer, cash or a loan:** the row is "If you paid by debit card or with a loan", with "Who else to ask: your bank or the lender." under it. It starts open, because the 120 days to ask a bank for the money back stand only there. The person can close it. The credit card row starts closed, as approved.
- **A fault with no short name** keeps the tester's words in the questions and the price talk, because there is no shorter true name. The checklist says it once. Every sample fault on a last MOT has a short name.
- **The seller questions** use the short names on every screen that shows them: the car window, Compare and the report card.
- **Private sale:** all of it stays open. There is no card row and no letter.
- **A car that must not be driven** has no insurance line, as today, so its closed row is "Checks for any car (4)".
- **Time limits** close only after an answer. Their names, dates and "You are here" stay in view.
- **Early words of a car answer** do not show, because the card takes their place at once.

## How that test is proved

`AnswerCardsMatchSummaryTests` works out from the records alone which sentences the card must have, and in which colour. It then compares both ways, for all the facts, each one alone and each one left out. It fails for a fact id, a maker of facts, a record or a value in a sentence that it does not know.

Each of these changes to the code was made in a copy, and each made the test fail:

- **Car:** colour, fuel or Euro number dropped.
- **ULEZ:** "Meets" and "Does not meet" swapped, an estimate shown as a pass, the reason dropped.
- **Tax status:** each one dropped (taxed, SORN, untaxed, unknown, any other).
- **MOT status at DVLA:** each one dropped (valid, valid until, ran out, not valid, no details, unknown, any other), and the last day dropped.
- **Colour of the line:** green beside a failed last test, green after DVLA's date has passed.
- **Sources:** DVSA, DVLA, "emissions", the sample note or "source not known" dropped.
- **Mileage:** a drop shown as no drop, the two readings swapped, the number of readings dropped.
- **Last test:** "Passed" and "Failed" swapped, the last day, an earlier fail or the recall dropped.
- **MOT items:** the grade, a repeat or the count of a cut list dropped, a fail and its retest counted as two.
- **Something new:** a made-up fact id, fact, maker of facts, or value in a sentence.
