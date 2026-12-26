# Enough mileage readings to say "no drop" (issue #246)

**What changes:** two readings were enough to say that the mileage did not go down. A failed test and its retest gave two readings from one visit, and an old pair counted even when the newest MOT had no reading. The main answer could then be "Nothing worrying on its records".

## The rule

"No drop" needs readings at least 330 days apart, and one from the newest day that the car was tested. The API already needs 330 days for the yearly figure, because two yearly tests can be 11 months apart. Otherwise the page and the AI answers say which of these is true:

- the newest MOT has no mileage reading
- there are not enough mileage readings to compare
- the mileage readings are too close together to show a pattern

The main answer is then "Nothing worrying found, but we could not check everything", or a more important finding. A drop always counts, however close the readings are.

`mileageGap` in `checks.ts` and `MileageGap` in `JevVerifiers.cs` hold the same rule.

## Cases and tests

| Case | Test |
|---|---|
| 329 and 330 days, a retest, no newest reading, one or none | `checks.test.ts`, `JevVerifiersTests.cs` |
| The main answer for each | `buyerAnswer.test.ts` |
| The words in the AI answers | `AnswerFactsTests.cs` |
| Sample cars keep their answers | `journeys/sample-cars.spec.ts` |

## Docs checked

No library or outside rule changes. DVSA says in its [API specification](https://documentation.history.mot.api.gov.uk/mot-history-api/api-specification/mot_history_open_api_specification.yml) that a reading can be missing or unreadable (`odometerResultType`).

## Checks

`make check`, a fresh review, then `@codex review`.
