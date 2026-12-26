# What similar cars fail their MOT on (issue #132)

**What people see:** ask "What do cars like this fail on?", or press "Similar cars" on the car card. A card in the chat says how many cars of the same make, model and age failed at first, beside all cars of that age, what they failed on most, and whether this car's mileage is normal for its age. "View details" adds every part, the change with age, and how we count. "What to check" opens the list for the viewing. No AI takes part.

## What the owner chose (26 December 2026)

- The mock-up for phone, desktop and window: "Yes, build it (Recommended)".
- The fewest tests that we show: "500 tests (Recommended)". With 500, the rate is off by up to about 4 points either way.
- The data: "Yes, 2025 files (Recommended)", after asking "What are we not goi kg for 2025?".

Two things differ from the mock-up. "Cars like this Fiesta" replaces "Fiestas like this one", because many names have no good plural, such as "3 Series". The chart says "Age 9: 34%" and not "Now", because the age is from the last MOT.

## Where the figures come from

DVSA puts every MOT test of a year on its website, with no number plates, under the Open Government Licence v3.0. For 2025 that is 9.2 GB, which never goes into the repository. `tools/similar-cars.cs` reads it in about 20 seconds and writes `backend/data/similar-cars/2025.csv` (about 380 KB). It has whole counts for each make, model and age with 500 tests or more. The API reads it once and keeps it in memory. The yearly update is #315.

- 33,210,774 full tests of cars and small vans (class 4), 27.7% failed at first. The groups in the file cover 96.8% of them.
- "Failed at first" is DVSA's results F and PRS. PRS means repaired within the hour. Retests are left out.
- A test counts once for each part, however many faults the part had.
- The parts are DVSA's own groups, with two changes: the exhaust system and the drive shafts are apart from "Body, chassis, structure", where DVSA puts them. They were about two thirds of the faults in that group, and people would read them as rust.

## Rules

1. The age is the car's whole years at its last MOT, from DVSA's first used date. The script and the API share this code, and the code that finds the model name.
2. With no MOT, no age, no model, no history or too few tests, the card says which, and shows no figure.
3. The API sends counts. One file on the page (`similarCars.ts`) makes every percentage and sentence, so two places cannot differ.
4. A car whose mileage goes down is not compared, and the card says why.
5. "Also on this car's last MOT" shows only for a part that the tester's words name.
6. The card always says that it is about similar cars, not this one.

**After the fresh review:** the label for this car's own MOT goes by the tester's words, so a track rod is steering. More questions go to the assistant, such as those about rights, a warranty or one repair. The name rules keep the Aygo X, Shogun Sport, Megane Scenic, Focus C-Max and DS3 Crossback apart from the cars they share a name with, for recalls too.

**Limit:** a nine year old Transit Custom has too few tests under its own name, and a Transit has many. Older records probably call many Customs only "Transit". The window says so for a Transit.

## Tests

`SimilarCarsTableTests` (the lookup, each reason for no answer, the real file), `similarCars.test.ts` (questions, words, mileage), the chat page tests, `frontend/journeys/similar-cars.spec.ts` (sample cars from question to window) and `frontend/e2e/similar-cars.spec.ts` (access checks in both themes, a 320 px phone). Pictures at 320, 390, 820 and 1440 px in light and dark were looked at.

## Docs checked

- [Anonymised MOT results](https://open.data.dvsa.gov.uk/mot-anonymised/index.html) and its user guide, for the results, the test types and DVSA's own way to count.
- [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), which asks for the source to be named. The window names it and links both.
- [File-based C# apps](https://learn.microsoft.com/en-us/dotnet/core/sdk/file-based-apps), for `#:project`.
- [The dialog element](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog), used as before.
