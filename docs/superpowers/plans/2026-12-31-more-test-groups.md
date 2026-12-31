# More test groups on GitHub (#638, first step of #646)

## Why

On 31 December 2026 the Safari groups ran out of their 15 minutes while tests still passed, and #619 and #644 left the
merge queue. The owner chose to split the groups that evening: "Yes, split tonight (Recommended)".

## Changes

1. `ci.yml`: Chrome goes from 3 groups to 4, and Safari from 2 to 4. The time limit stays at 15 minutes.
2. `backend-dotnet.yml`: the unit tests with the C# code check, and the whole journeys, run at the same time.
   A third job waits for both. It has the old name, `dotnet build and test`, because `main` requires that name.
3. `tools/check_ci.py`: a new check fails when a required check does not need, read and test the result of every other
   job in its file, or can be skipped.

## Tests

- `test_check_ci.py`, "each way to miss a job is found": takes away one thing at a time in both files.
- The pull request's own run shows the time of each group. The numbers go in #646.

## Not in this step

More browsers in each job, one build that all the groups share, and what runs on a pull request (#646).
