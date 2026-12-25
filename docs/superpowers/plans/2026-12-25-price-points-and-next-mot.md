# Price points and next MOT plan (issues #140 and #141)

**Goal:** a buyer sees which recorded faults are fair to raise about the price, and what to look at before the next MOT.

## Behaviour and tests

| Case | What the page shows | Test |
|---|---|---|
| Faults on the latest MOT | Each open fault, most serious first, with its grade, the date of the test and of any earlier test that says the same | "names each open fault with its grade and test dates" in `buyingPoints.test.ts` |
| No tests, a clean test, or only faults fixed during the test | No price section | "has none for" in the same file, and "shows no price points" in `case-file.test.tsx` |
| A dangerous or major fault | It says to get it fixed first, whatever the price. The MOT box mentions it too | "puts a serious fault first in the price talk" in `case-file.test.tsx` |
| DVLA says "Valid", but its date has passed and the last result is unknown | "MOT status not known", and no due date | "does not call an MOT valid" in `case-file.test.tsx` |
| Any car | No amount and no discount | "gives points for the price talk, with the test date and no amount" in `case-file.test.tsx` |
| Minor faults, advisories, and faults that came back | They are on the MOT list. A new major fault is not | "lists minor faults and advisories" in `buyingPoints.test.ts` |
| When the MOT is due: DVLA and DVSA dates that differ, one missing, run out, not valid, a fail, nothing known | One sentence that agrees with "The other checks" | "says when it is due" in `buyingPoints.test.ts` |
| DVLA knows about a newer MOT that we could not read | Both sections say that they may be out of date | "says so in both lists" in `case-file.test.tsx` |
| Keyboard and accessibility | The MOT list opens with Enter and passes axe when open | "the next MOT list opens with a keyboard" in `case-file.spec.ts` |

## Decisions

- The MOT list starts closed and shows the due date and the number of items. Good free checklists already exist, so it stays small.
- No link between a fault and a price: we have no trusted source of repair prices.
- One function gives the MOT's last day (`motValidUntil`), so two places cannot disagree.
- It does not say that a car "needs a new MOT", because [historic vehicles](https://www.gov.uk/historic-vehicles) may not.
- No new packages and no AI.

## Docs checked

- GOV.UK, [MOT test result](https://www.gov.uk/getting-an-mot/after-the-test): minor and advisory problems are "to monitor or fix in the future".
- GOV.UK, [the MOT test](https://www.gov.uk/getting-an-mot/the-mot-test): "The test does not cover the condition of the engine, clutch or gearbox."
- GOV.UK, [checks when buying a used car](https://www.gov.uk/checks-when-buying-a-used-car): it says to check the MOT history, and gives no advice on the price. So our points only repeat the record.

## Also in this change

- Running costs are in `docs/planning/product-direction.md`, in pounds, as the owner asked.

## Checks

`make check`, a fresh review, then `@codex review`.
