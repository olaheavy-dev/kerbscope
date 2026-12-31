# List, open and delete saved cars (#565)

## Goal

A signed-in person can see and delete what they saved. Step 2 of [the accounts plan](2026-12-30-accounts.md). There is no page yet, so there is no journey test.

## How it works

[docs/DATABASE.md](../../DATABASE.md#listing-opening-and-deleting) lists the calls, the limits and the lock. They replace `/v1/cases/status` and `/v1/cases/lookup`, which no page used.

## Choices

* A car with only a saved conversation is in the list, with no day of a check. So it can be opened and deleted like a car.
* The answers with no car are not a car. The list counts them, and they have their own calls. The word `GENERAL` never leaves the server.
* The list holds 50 cars and says when there are older ones. They show when a newer one is deleted. The limit on how many a person may save comes with step 5.
* Every call that sends a body reads it, `{}` too, so a large body is refused.
* Only `vehicle_case_files` gets the right to delete. The runs go with their car by the foreign key, which needs no right of the app's role. The issue's list says "the two tables". **31 December 2026:** deleting one conversation (#587) needs the right on `vehicle_case_runs` too ([The app's role](../../DATABASE.md#the-apps-role)).
* The lock is named by the two number form of PostgreSQL's advisory locks, which cannot meet the lock of `migrate`. Step 6 takes the same lock.

## Query plans

Read with `EXPLAIN ANALYZE` on 102,000 cars and 408,000 runs of 2,000 people: the list, the count of answers with no car and both deletes use the indexes that exist, and each took under 1 ms. No index was added.

## Before the release

The app's role on a database that already runs needs `DELETE` on `vehicle_case_files` first ([The app's role](../../DATABASE.md#the-apps-role)).

## Tests

`SavedListTests.cs`, `SaveAndDeleteTests.cs`, `SaveFailureTests.cs` and `DatabaseStepTests.cs`.
