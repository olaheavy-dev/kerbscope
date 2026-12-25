# Fail shortly before a pass plan (issue #217)

**Goal:** a buyer sees why a car failed its MOT when it passed a few days later. MK15 CLI failed with a badly rusted sill and passed two days later, and the car page said "nothing to watch".

**Cause:** the page looked only for a fail on the same day as the pass.

## Decisions

- **No limit in days.** Every fail since the last pass on an earlier day counts. A limit of 10 working days (the GOV.UK limit for a partial retest) would hide a car that failed and then passed a full test three weeks later. Each fail shows its date, so the buyer can judge it.
- Such a car is never "Nothing worrying on its records". The headline is "Worth a look, but ask why it failed its MOT before it passed". It ranks above items on the later pass, because a fail is more serious. The same is true when both tests are on one day.
- The same rule serves the buying answer, the fault list, the seller questions, the garage quote and its message, and the facts for the AI answers.
- The faults are not marked on the car, because the later pass does not list them.

## Cases and tests

| Case | Test |
|---|---|
| Several fails since the last pass, oldest first, each fault once with its newest date | "counts every fail since the last pass on an earlier day" in `faults.test.ts` |
| A fail before an earlier pass does not count | "is null for" in `faults.test.ts` |
| The buying answer asks about the fail, and never says "Nothing worrying" | "never calls a car clear when it failed on" in `buyerAnswer.test.ts` |
| With two failed tests, each fault has its own date | "says which failed test each fault came from" in `case-file.test.tsx` and `garageMessage.test.ts` |
| The fault list never says "nothing to watch" | "shows a fail from a few days before the pass" in `case-file.test.tsx` |
| The seller questions ask for the bill | "asks what was done between a fail on an earlier day" |
| The garage quote and its message give the date of the failed test | "gives a fault from an earlier failed test its own date", and the table in `garageMessage.test.ts` |
| The AI facts name each fail | `EveryFailSinceTheLastPassIsNamedWithItsDate` |
| Whole journey, with MK15 CLI | "MK15CLI" in `sample-cars.spec.ts` |

## Docs checked

- [Getting an MOT: retests](https://www.gov.uk/getting-an-mot/retests) on GOV.UK: a partial retest is possible within 10 working days. After that the car needs a full test

## Checks

`make check`, a fresh review, then `@codex review`.
