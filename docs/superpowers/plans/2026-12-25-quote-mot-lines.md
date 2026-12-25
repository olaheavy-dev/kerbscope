# Quote lines and the last MOT plan (issue #143)

**Goal:** a driver sees which lines of a garage quote are about something that the last MOT recorded.

**Shape:** an optional number plate on `/quote`. The page asks for the car's records with the existing audit call, and `frontend/src/lib/quote/motLines.ts` compares the words. No AI, no new packages and no cost.

## Rules

- A line matches when it names the same part, at the same end and on the same side.
- When the end, the side or the part is missing on either one, the match is unclear.
- "Discs", "a pair" and "both" cover both sides.
- A different part, end or side is not a match.
- Words that name no part that we know, such as "Labour", are not compared.
- After a same-day retest, the faults of the failed test count too.
- A discount is not compared.

## Cases and tests

| Case | Test |
|---|---|
| Recorded, unclear, not recorded, not readable | The four tables in `motLines.test.ts` |
| Items that no line mentions | "lists what is recorded but is not on the quote" |
| A retest on the same day | "keeps what a failed test found" |
| The fault, the date and the place are shown | "shows which lines the last MOT recorded" in `quote.test.tsx` |
| No tests, or a history that could not be read | "says why there is nothing to compare" |
| The plate is not found: the sums still show | "still checks the sums when the plate is not found" |
| Phone and desktop, with axe | "the last MOT comparison fits every screen size" in `quote.spec.ts` |
| Whole journey, with YP17 KRI | "garage quote: each line is compared with the last MOT" |

## Decisions

- Word rules, not AI: the same quote always gives the same answer, it is free, and a doubtful match is called unclear. An AI reading can come with photos (#145).
- The page says "We found nothing about this", and never that work is not needed.

## Docs checked

- [MOT inspection manual, brakes](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/1-brakes): the names that testers use, such as "brake linings". The [steering](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/2-steering) and [suspension](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension) sections too
- [Getting an MOT, after the test](https://www.gov.uk/getting-an-mot/after-the-test): what each result means

## Checks

`make check`, a fresh review, then `@codex review`.
