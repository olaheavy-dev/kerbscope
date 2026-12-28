# Whole journeys plan (issue #209)

**Goal:** every feature is tested from the browser to the API and back, with the made-up sample cars.

**Shape:** `make e2e-journeys` starts the real API and the production build of the page, and runs `frontend/journeys/` in a browser. No test prepares an answer. No new packages and no cost.

## Cases and tests

| Case | Test |
|---|---|
| No live service or AI key can be used | "every sample car has a journey, and no live service is used" |
| Every sample car gives its answer | `sample-cars.spec.ts` and the [first MOT journeys](2026-12-28-first-mot-date.md) in `car-card.spec.ts` |
| A question from the home page, with a choice of topic, then a follow-up | "home page: check a car, ask a question" |
| The repair price calculator | "home page: taking a repair off the quote changes the total" |
| A fault code | "car page: a fault code is explained" |
| Every sample car is offered on the car page, and another plate can be checked | "car page: every sample car is offered" |
| A plate that is not a sample | "home page: a plate that nobody has is explained" |
| A dealer sale gets a draft letter, a private sale does not | Two "car page" tests in `features.spec.ts` |
| A garage quote, wrong and then right, and one that is refused | Two "garage quote" tests |
| A car too new for an MOT is not called unreadable | `Sample_cars_without_a_valid_mot_never_gain_one` in `JevVerifiersTests.cs`, and its journey |

## The sample cars

Every plate ends in I, which DVLA never uses, so none can be a real car.

| Plate | Car | Shows |
|---|---|---|
| YP17 KRI | Ford Fiesta | Two advisories |
| LD21 VWI | Volkswagen Golf | Nothing worrying |
| MK15 CLI | Vauxhall Corsa | Mileage that went down |
| BD18 KMI | Vauxhall Astra | A dangerous fault and a failed MOT |
| SF14 HTI | Volkswagen Polo | An expired MOT, off the road |
| NK25 ZTI | Kia Picanto | Estimated first MOT month |
| KT26 ZZI | Toyota Yaris | First MOT date supplied by DVSA |
| WN16 VDI | Ford Transit Custom | A van |
| LB20 EVI | Nissan Leaf | An electric car |

## Decisions

- On 25 December 2026 this added 75 seconds to that job. It took about 4 minutes in all, and runs beside the longer `make check`.
- The API starts with `env -i`, which gives it none of the machine's settings.
- On CI the journeys run in the backend job, the one with the .NET SDK. It is not a new required check, so whoever merges reads that job too, as the merge rules already ask.
- The Picanto keeps its 2025 year until 2028. A "25" plate is then too old for a car with no MOT, so the plate needs changing.
- The older browser tests stay. They cover states that a sample car cannot make, such as an outage.

## Docs checked

- [Playwright, web server](https://playwright.dev/docs/test-webserver): a list starts more than one server.
- [Number plates that DVLA does not use](https://dvlaregistrations.dvla.gov.uk/help/)

## Checks

`make check`, a fresh review, then `@codex review`.
