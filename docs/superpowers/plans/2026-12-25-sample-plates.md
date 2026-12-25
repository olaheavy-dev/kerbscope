# Sample plates plan (issue #137)

**Goal:** no made-up fault is ever tied to a plate that a real car could have, and the pages say plainly when the cars are made up.

**Written late:** the code was built before this plan. It records the behaviour that the tests check.

## Behaviour and tests

Page tests are in `frontend/src/app/page.test.tsx`, car page tests in `frontend/src/app/cases/[reg]/case-file.test.tsx`, API tests in `backend/tests/Kerbscope.AcceptanceTests/ProviderErrorTests.cs`.

| Case | What happens | Test |
|---|---|---|
| A sample plate | It can be checked, and it holds an I, so it cannot be a real plate | `EverySampleCar_CanBeChecked_AndCannotBeARealPlate` |
| A DVLA or DVSA key is set (empty) | The API offers no sample cars | `WithoutADvlaKey_TheAnswerDoesNotPromiseSampleCars` |
| No keys | The home page says that the cars are made up, and one press checks one | "says when only made-up cars are available, and checks one with a single press" |
| The answer has not arrived (loading) | The home page makes no claim about where the records come from | "names DVLA and DVSA only once it knows that real records are used" |
| The request fails (error) | The home page still makes no claim | "makes no claim about the records when the answer fails" |
| A later request fails (edge) | The page keeps what it knew | "keeps what it knows about made-up cars when a later answer fails" |
| The car page | It offers made-up cars only beside made-up records | "offers made-up cars only beside made-up records" |
| A phone | The notice fits | "a demo with made-up cars offers one to try, and still fits a phone" in `frontend/e2e/home-workspace.spec.ts` |

## Decisions

- The page asks the API (`GET /v1/vehicles/sample-cars`), because only the API knows whether it has keys.
- The new call uses the generated API types. Moving the older calls is a separate issue.
- No new packages.

## Checks

`make check`, a fresh review, then `@codex review`.
