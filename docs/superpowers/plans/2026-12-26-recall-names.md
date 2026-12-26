# Find the recalls of cars that the MOT records shorten (follow-up to issue #131)

**What people see:** the owner of a C-Class, an E-Class or a Range Rover Evoque now gets the recalls that may apply. Until now many of them read that we could not find the model in DVSA's file. The card never said that such a car had no recalls.

## How we found it

For similar cars (#132) we counted DVSA's open MOT results for 2025 and looked up every popular model in DVSA's recall file. The lookup missed these. The numbers are MOT tests in 2025, without retests:

| The MOT record says | Tests | The recall file says |
|---|---|---|
| "C" and "E" (Mercedes-Benz), and "A" and "V" in the same way | "C" 344,539 and "E" 216,428 | "C-CLASS", "E CLASS" |
| "R ROVER EVOQUE", "RROVER SPORT", "R R EVOQUE", "R ROVER VELAR" | about 41,000 | "RANGE ROVER EVOQUE", "RANGE ROVER SPORT", "RANGE ROVER VELAR", "RANGE ROVER" |
| "TUCSON SE CONNECT", "I10 SE CONNECT" (a trim, not a van) | about 39,000 of Hyundai | "TUCSON", "I10" |

One thing was worse than a miss: "DISCOVERY SPT" and "DISCOVERY SPRT" (about 8,800 tests) got the recalls of the Discovery, which is another car than the Discovery Sport. The fresh review found it.

## Rules

1. One letter of Mercedes-Benz is that class. This is not so for Lexus, or for an "E SPRINTER".
2. A shortened "Range Rover" or "Discovery" is that car, and "SPRT" or "SPT" after it is "Sport". The card writes the name in full.
3. "Connect" is another car only after "Transit" and "Tourneo".
4. A model that the file does not have, such as the Kia Venga, still says so.

## Tests

`RecallCatalogueTests`, "Knows the same car under two names": each name above against the name in the recall file, and pairs that must stay apart, such as "DISCOVERY SPT" and "DISCOVERY". After the change, models with about 98% of the tests are in the file. The rest are mostly old or imported cars.

## Docs checked

- [Anonymised MOT results 2025](https://open.data.dvsa.gov.uk/mot-anonymised/index.html), Open Government Licence v3.0.
- [C# list patterns](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/operators/patterns#list-patterns).
