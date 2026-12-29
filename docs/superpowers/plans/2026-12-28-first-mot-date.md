# The first MOT date from DVSA (#241)

For a new vehicle, prefer DVSA's first MOT date to the estimate from the registration month. Keep the current answer for vehicles with tests, an unread history, an expiry or a warning from DVLA.

1. In `GovUkClientsTests`, read a made-up newly registered vehicle with no test list, an empty list and a real calendar date. Try missing, empty, impossible, incorrectly typed and malformed dates. If DVSA sends tests, ignore the first date even when a test cannot be read.
2. Carry a nullable date through the MOT profile and the audit response. Refresh the types with `make api-types`. Keep the response readable during a deployment with an older API.
3. In `buyingPoints.test.ts`, check a full date with its source, an absent or broken date, an earlier date, an unread record and a car with tests. Keep the estimate and its wording where the date is absent. The existing `NextMot` window consumes the answer without a change to its props.
4. Use the made-up Toyota Yaris KT26 ZZI for the official date and the Kia Picanto NK25 ZTI for the estimate. In `journeys/sample-cars.spec.ts`, the “KT26ZZI” and “NK25ZTI” journeys check the wording and GOV.UK link in chat. “every sample car has a journey, and no live service is used” compares all nine entries with the API. Check the sample list, the phone and desktop views, then run the full checks and independent review.

## Docs checked

- [DVSA MOT history API specification](https://documentation.history.mot.api.gov.uk/mot-history-api/api-specification/mot_history_open_api_specification.yml), `NewRegVehicleResponse`. The nullable `motTestDueDate` string has format YYYY-MM-DD. The new registration response does not require a list of tests.
- [.NET calendar date parsing](https://learn.microsoft.com/en-us/dotnet/api/system.dateonly.tryparseexact?view=net-11.0), [JSON value kinds](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonelement.valuekind?view=net-11.0) and [OpenAPI response descriptions](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-11.0).
- The [original estimate](2026-12-26-first-mot.md) keeps its current limits. Only the official date supplies a day. No live plate or key is needed for these checks.

## What the buyer sees

The screenshots use made-up cars and the local audit API. The Toyota before view omits the new field to reproduce the old response. Both after views use the response unchanged. The Kia has no supplied date. The sample years move with the clock.

| Screen | Toyota before | Toyota with DVSA date | Kia with estimate |
| --- | --- | --- | --- |
| Phone | [Estimated month](../../assets/241/before-390-KT.png) | [Day and source](../../assets/241/after-390-KT.png) | [Unchanged estimate](../../assets/241/after-390-NK.png) |
| Desktop | [Estimated month](../../assets/241/before-1440-KT.png) | [Day and source](../../assets/241/after-1440-KT.png) | [Unchanged estimate](../../assets/241/after-1440-NK.png) |

`Audit_HasAFirstMotDateOnlyWhenSupplied` checks the date in the response and null for both a new car without a date and a car with tests. The owner approved the [shared file change and wording](../../decisions/README.md#register). A check with a real new car stays private.
