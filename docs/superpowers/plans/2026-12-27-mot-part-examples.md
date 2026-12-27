# Test MOT fault placement offline (#326)

Extend the tests for [#302](https://github.com/olaheavy-dev/kerbscope/issues/302). A fixture is a fixed set of test inputs. Both unit suites read the same [fixture](../../../backend/tests/Kerbscope.UnitTests/Data/mot-parts.json).

1. Keep only complete, approved fault phrases and grades. Discard the vehicle, test identifiers, dates, model, mileage, order and links between items. Strip the trailing MOT rule reference and standardise case. Drop unmatched comments altogether. Sort the distinct examples by wording. The fixture check rejects extra fields, duplicates and unapproved wording.
2. Give each example an expected area, side, end and part by reading the words. Check the area through the DVSA response reader with a made-up test. Check empty, blank and unknown input separately.
3. Try each example on every model file. Check the actual highlight, a missing part and a missing side. Run the existing .NET and Vitest suites in CI. No live lookup, credentials or change to CI.

## What runs in CI

- `MotReaderPlacesTheExamplesInTheAreasExpectedByTheViewer` passes each fixture line through the DVSA reader. `EmptyAndBlankItemsDisappearAndUnrecognisedWordsHaveNoLocation` uses invented input.
- In `realParts.test.ts`, “keeps the shared MOT examples anonymous and distinct” checks the 41 rows in the fixture, fields and wording. The test accepts complete phrases recognised by `shortName`, including a trailing “both”, and three explicitly listed lines. “reads $text ($type) in $zone” tries each example on the six shapes already loaded in the suite.

## Front exhaust placement ([#327](https://github.com/olaheavy-dev/kerbscope/issues/327))

The three examples starting with “Front Exhaust” exposed a fault. The viewer recognised the word “Front” but showed the rear pipe. Put a pin under the front of the car. The models have no separate front pipe to light up. Leave the rear pipe alone.

Check all six models in `realParts.test.ts`, including “keeps a rear exhaust leak at the rear”. In `defectZones.test.ts`, check both ends on each car picture and on the underneath drawing. Compare the same made-up test with a minor front leak [on a phone](../../assets/326/phone.png) and [on desktop](../../assets/326/desktop.png).

The screenshots use “Hot Hatchback” by [vinish.dev](https://vinish.dev/free-3d-models/realistic-cars), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Example

| Fault wording | Expected result |
| --- | --- |
| Nearside Rear Brake pad(s) wearing thin | Rear left pad on models that have it. The van has a pin only. |
| Rear Brake pad(s) wearing thin | No side given. Leave the pads unlit. |
| Rear Brake pad(s) wearing thin both | Both rear pads on models that have them. |

There are no complete histories or frequencies here. These cases catch regressions. They cannot measure coverage or accuracy across UK cars.

## Sources checked

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). The examples come from the [DVSA MOT history API](https://findtransportdata.dft.gov.uk/dataset/mot-history-api). See the [API specification](https://documentation.history.mot.api.gov.uk/mot-history-api/api-specification) and [ICO guidance on identifying people by linking records](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/anonymisation/how-do-we-ensure-anonymisation-is-effective/).
