# Say that the tax stays with the seller (issue #247)

**What changes:** the tax check on the car page said "Taxed. Tax is due on 1 March 2027." A buyer could read that as taxed until March. It now adds: "The tax does not come with the car, so you must tax it before you drive it." The report card already said so, and both now use the same words from `OtherChecks.tsx`.

It shows only when DVLA says "Taxed". SORN, not taxed and not known stay as they are.

## Cases and tests

| Case | Test |
|---|---|
| Taxed, taxed with no date, a date that has passed, SORN, not taxed, not known | `OtherChecks.test.tsx` |
| The report card keeps its words | `card.test.ts` |
| From the browser to the API | `journeys/sample-cars.spec.ts` |

## Docs checked

- GOV.UK, [Tell DVLA you've sold, transferred or bought a vehicle](https://www.gov.uk/sold-bought-vehicle): "The tax is not transferred to you when you buy the vehicle." It also says to tax a vehicle "before you drive it", or declare it off the road. So the sentence says "before you drive it", and the report card now does too.

## Checks

`make check`, pictures of the car page, a fresh review, then `@codex review`.
