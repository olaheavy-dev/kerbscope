# Six browser groups on GitHub (#646)

## Why

After the first split (#648) a run of the tests still took 9 to 11 minutes on 1 January 2027, and the slowest browser
group decided that. In the run on `main` of 00:44 UTC the tests of a group took 6.3 to 8.4 minutes, and the install,
the build and the download of the browser image about 1.2 minutes more. The owner chose "6 groups each (Recommended)".

## Change

`ci.yml`: Chrome and Safari go from 4 groups to 6 each. Playwright gives each group its share of the tests
(`--shard`, through `make e2e-part`). The time limit of a group stays at 15 minutes. `make check` waits for every
group, as before, and it is the one check of this workflow that `main` requires.

## What we expect, and how we check it

- The estimate is 7 to 8 minutes for a run, in place of 9 to 11. Playwright divides the tests by file, so the groups
  are not even: the largest Chrome group would have 348 tests, which is 74% of the largest one today (468), and not
  two thirds. The slowest group of 1 January took 11.5 minutes. This is an estimate. The pull request's own run gives
  the real times, and they go in #646.
- What the runs gave (pull request #656, two runs of one commit): 9.3 and 9.4 minutes for a run, so the estimate was
  wrong. Chrome 5/6 took 9.1 and 9.2 minutes and the other 11 groups 4.3 to 7.7. That group holds the slow files of
  the phone size, such as `car-window.spec.ts`. No group waited for a free machine. More groups do not help from
  here: the groups need even time.
- `tools/check_ci.py` fails if a group is missing from the list or is there twice. New tests in `test_check_ci.py`:
  "a browser group that is missing or listed twice is found for any number of groups", and "the workflow has six
  groups for each browser".
- A pull request then starts 23 jobs at once, counted from the workflows: 13 in CI, 2 for the backend, 3 for CodeQL,
  2 that check the workflows and 3 single checks. The merge queue starts 21. About 17 of them take more than a
  minute or two. GitHub runs 20 at the same time on the free plan
  (https://docs.github.com/en/actions/reference/limits). So even one run can wait a short time for a short job to
  end, and two runs at once wait for each other. If that costs more than the split saves, go back to 4: change the
  rows in `ci.yml` and the number in the test "the workflow has six groups for each browser". Since the plan for
  [even groups](2027-01-01-even-browser-groups.md), also give `mk/ci.mk` a list of sizes for the new number of groups.

## Not in this step

Running all the tests once, three browsers on a machine, and one build that the groups share (#646).
