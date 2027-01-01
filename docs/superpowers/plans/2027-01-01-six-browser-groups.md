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

- A group gets about two thirds of the tests that it has now. The estimate is 5.4 to 6.8 minutes for a group and about
  7 minutes for a run. This is an estimate. The pull request's own run gives the real times, and they go in #646.
- `tools/check_ci.py` fails if a group is missing from the list or is there twice. New tests in `test_check_ci.py`:
  "a browser group that is missing or listed twice is found for any number of groups", and "the workflow has six
  groups for each browser".
- One run starts about 17 longer jobs. GitHub runs 20 at the same time on the free plan
  (https://docs.github.com/en/actions/reference/limits). So two runs at once wait for each other. If that costs more
  than the split saves, go back to 4: it is one line for each group.

## Not in this step

Running all the tests once, three browsers on a machine, and one build that the groups share (#646).
