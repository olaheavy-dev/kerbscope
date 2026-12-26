# Score the quote and MOT comparison (issue #216)

**Goal:** we know how often the garage quote page is right about wording that it was not built from, and it says "not clear" less often.

## What changes

- **Four sets of 120 questions** in `frontend/src/lib/quote/exam/`. Each has a quote line, the MOT items and the right answer. Someone who had not seen the code wrote each set.
- **`exam.test.ts` scores them** in the normal page tests, with no AI and no cost. It fails when a score goes down, when the page claims more than the right answer does, or when it says "no match" for something that the MOT recorded.
- **The matching reads more words:** garage shorthand ("n/s/f lwr ball jt"), sizes and codes, common brands, the testers' official wording, and jobs that no MOT covers (servicing, clutch, belts, air con).
- **A few parts have one place:** a track rod end is nearly always at the front, so a line that gives only the side is enough, unless the other text says rear.
- **A fresh reviewer attacked the word lists** with pairs of a line and an MOT item that look alike. Their pairs are now tests. They also found old mistakes, such as "Front discs and pads nearside" matching a disc on the other side.

## Scores

| Set | Before | First try, unseen | Now |
|---|---|---|---|
| First | 62 | used to build it | 103 |
| Second | 45 | 50 | 78 |
| Third | 41 | 59 | 66 |
| Fourth | 49 | 61 | 62 |

Only the first try counts as a fair score, because the code was then improved with that set. The fair score today is **61 of 120**, and the old code got 49 on the same questions. The first tries were on code that was changed before it was committed, except the fourth, which is commit `e66533f`.

- It made no overclaim on the third and fourth sets. On the fourth it said "no match" once when the MOT may have recorded the line, and that is fixed. On the second it made one, "H/brake adjust" for a handbrake below its minimum, and that is fixed too.
- The first three sets scored a little higher before the reviews. Those answers came from words that could also hide a wrong match, so they went.
- Most wrong answers are "not clear" or "not compared", which cost an answer but do not mislead.

## Decisions

- **Stop adding words here.** Each round added less for unseen lines. A much better score needs an AI to read the line, which costs money, so it waits for the owner.
- **A set's answers stay as they were written,** also when we disagree with one.
- **A bulb matches only a lamp that does not work,** and an adjustment is not a new part.
- **A word counts only for its own job.** Two jobs side by side never lend each other a place, "both", a plural, "new" or "not working". Two places in one job ("front discs/rear pads") make its place unclear. `jobs.test.ts` joins jobs in twelve ways, on a quote and in one MOT item, and checks that two together never claim more than each alone.
- **A word about the work goes back to its part.** "N/S/F tyre - puncture repair" and "headlight: bulb" are one job, so neither looks like a new tyre or a new headlight.
- **A part that a line only mentions is not renewed:** "brake pipe to caliper", "wheel off to fit caliper".
- "Driver side" stays unclear, because a car from another country can have its wheel on the left.

## Cases and tests

| Case | Test |
|---|---|
| Shorthand, sizes, brands, a rule number in the middle | "is recorded" in `motLines.test.ts` |
| A possible cause, or the whole part for a small fault | "is unclear" |
| A job that no MOT covers, beside a fault with a similar word | "has no match" |
| A service on the same line as a recorded part | "says when only a part of the line is recorded" |
| A look-alike part, corner or job, from the reviews | "does not claim that" and "does not say no match for" |
| Two jobs, a loose place or a job word, joined in every way | `jobs.test.ts` |
| Unseen wording | `exam/exam.test.ts` |

## Docs checked

- [MOT inspection manual](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles): the words that testers use
- [`it.each`](https://vitest.dev/api/test#test-each), Vitest

## Checks

`make check`, a fresh review, then `@codex review`.
