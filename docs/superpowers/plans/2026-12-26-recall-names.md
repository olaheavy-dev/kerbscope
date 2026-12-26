# Find the recalls of cars that the MOT records shorten (follow-up to issue #131)

**What people see:** the owner of a C-Class, an E-Class or a Range Rover Evoque now gets the recalls that may apply. Until now many of them read that we could not find the model in DVSA's file. The card never said that such a car had no recalls.

## How we found it

For similar cars (#132) we counted DVSA's open MOT results for 2025 and looked up every popular model in DVSA's recall file. The lookup missed these, with the number of first MOT tests in 2025:

| The MOT record says | First tests | The recall file says |
|---|---|---|
| "C", "E", "A", "V" (Mercedes-Benz) | "C" 344,539 and "E" 216,428 | "C-CLASS", "E CLASS" |
| "R ROVER EVOQUE", "RROVER SPORT", "R R EVOQUE", "R ROVER SPRT" | about 36,000 | "RANGE ROVER EVOQUE" |
| "TUCSON SE CONNECT", "I10 SE CONNECT" (a trim, not a van) | about 34,000 | "TUCSON", "I10" |

## Rules

1. One letter of Mercedes-Benz is that class.
2. A shortened "Range Rover" is a Range Rover, and "SPRT" is "Sport".
3. "Connect" is another car only after "Transit" and "Tourneo".
4. A model that the file does not have, such as the Kia Venga, still says so.

## Tests

`RecallCatalogueTests`, "Knows the same car under two names": each name above against the name in the recall file. After the change, models with 98.2% of the first tests are in the file. The rest are mostly old or imported cars.

## Docs checked

- [Anonymised MOT results 2025](https://open.data.dvsa.gov.uk/mot-anonymised/index.html), Open Government Licence v3.0.
- [C# list patterns](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/patterns#list-patterns).
