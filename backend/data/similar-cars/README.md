# Similar cars

One file for each year, for example `2025.csv`. Each line has counts of MOT tests for one make, model and age, with 500 tests or more. A line with `*` is for all cars of that age. No test and no car can be found from it.

- **Source:** DVSA, [anonymised MOT results](https://open.data.dvsa.gov.uk/mot-anonymised/index.html). Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
- **Made by:** `tools/similar-cars.cs`. Do not change a file by hand. Make it again after any change to `CarModelFamily.cs`, because the names in it come from there.
