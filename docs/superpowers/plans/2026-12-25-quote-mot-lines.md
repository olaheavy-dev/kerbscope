# Quote lines and the last MOT plan (issue #143)

**Goal:** a driver sees which lines of a garage quote are about something that the last MOT recorded.

**Shape:** an optional number plate on `/quote`. The page asks for the car's records with the existing audit call, and `frontend/src/lib/quote/motLines.ts` compares the words. No AI, no new packages and no cost.

## Rules

Reviews found wrong answers when the rules listed the doubtful cases. So the rules now list the certain cases, and all the rest is doubt.

- **Looks like this MOT item:** we know every word of the line and of the fault, and the fault names the same part, at the same end and on the same side.
- **Partly looks like this MOT item:** that is true of some of the line, but not of all of it.
- **No match found:** we know every word of the line, and none of the faults agree. The page lists every fault that it did not link, because a tester can use words that we do not know.
- **Nothing recorded:** only when the last MOT recorded no faults at all. Matching words can never prove more than that.
- **Not clear:** a part, an end or a side is missing, a word is unknown, or the line says "ok" or "not included".
- **Not compared:** there is a word that we do not know, and nothing on the MOT is near it.

More detail:

- Each job on a line is read alone, so "front discs and rear pads" is two jobs with two places. A place taken from the job beside it can never rule a fault out.
- "Discs", "a pair" and "both" cover both sides.
- After a same-day retest, the faults of the failed test count too.
- A discount is not compared. The notes of the tester are shown below the lines.
- The words are in `partNames.ts`. A gap there costs an answer, and never gives a wrong one.

## Cases and tests

| Case | Test |
|---|---|
| Recorded, partly, unclear, not recorded, not readable | The tables in `motLines.test.ts` |
| Items that no line mentions | "lists what is recorded but is not linked to a line" |
| Partly, may also be, put right, retest | "shows the rest of the record" in `quote.test.tsx` |
| A retest on the same day | "keeps what a failed test found" |
| The fault, the date and the place are shown | "shows which lines the last MOT recorded" in `quote.test.tsx` |
| No tests, or a history that could not be read | "says why there is nothing to compare" |
| The plate is not found: the sums still show | "still checks the sums when the plate is not found" |
| Phone and desktop, with axe | "the last MOT comparison fits every screen size" in `quote.spec.ts` |
| Whole journey, with YP17 KRI | "garage quote: each line is compared with the last MOT" |

## Decisions

- Word rules, not AI: the same quote always gives the same answer, it is free, and a doubtful match is called unclear. An AI reading can come with photos (#145).
- The issue asked for "nothing was recorded" on a line with no match. Three reviews showed that word matching cannot prove it, so the page says "No match found" and shows the other faults. It never says that work is not needed.
- The label is "Looks like this MOT item", not "Recorded at the last MOT". After three rounds of rare wordings that fooled the rules, the page claims only that the words match, and it shows the fault so that the driver can judge.

## Docs checked

- [MOT inspection manual, brakes](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/1-brakes): the names that testers use, such as "brake linings". The [steering](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/2-steering) and [suspension](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension) sections too
- [Getting an MOT, after the test](https://www.gov.uk/getting-an-mot/after-the-test): what each result means

## Checks

`make check`, a fresh review, then `@codex review`.
