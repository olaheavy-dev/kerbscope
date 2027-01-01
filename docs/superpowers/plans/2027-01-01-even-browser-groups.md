# Browser groups of even time (#646)

## Why

With 6 groups for each browser (#656) a run took 9.3 and 9.4 minutes on 1 January 2027, and one group decided that.
Playwright gives each group the same number of tests, in the order of the files, so the slow files of the phone size
came together in Chrome 5/6. The owner chose "Plan even groups (Recommended)" and then "Playwright's weights
(Recommended)".

## What was measured

From the time of each test in the logs of run 53148228145, second attempt:

| | Chrome | Safari |
| --- | --- | --- |
| Test time of all groups | 3,323 s | 2,675 s |
| An even sixth | 554 s | 446 s |
| The slowest group with equal numbers | 813 s (5/6) | 591 s (4/6) |
| The slowest group with the weights | 611 s | 535 s |

A group runs two tests at the same time, so 813 seconds of tests took 474 seconds. The install and the build take
about 78 seconds more in each group.

## Change

`mk/ci.mk` gives Playwright a list for each browser, `WEIGHTS_chrome_6` and `WEIGHTS_safari_6`, as the setting
`PWTEST_SHARD_WEIGHTS`. Each number is how many tests a group gets. No workflow changes, and no test moves between
files.

- Playwright still gives a whole file to one group, and the groups follow the order of the files. So the groups
  cannot be fully even: 611 and 535 seconds are the best that this order allows.
- The setting is in Playwright's code (`filterForShard` in `testGroups.ts`) and Playwright's own tests on GitHub use
  it. It is not in Playwright's documentation. If a new version drops it, the groups are equal again, a run takes
  about 9.4 minutes again, and every test still runs once.

## What we expect, and how we check it

- The estimate is about 7.2 minutes for a run: 611 seconds of tests at the speed of Chrome 5/6 today (474 seconds for
  813) are about 356 seconds, and 78 more. If a group runs as slowly as the slowest Safari group did, it is about
  7.7 minutes. The last estimate for this work was wrong, so this one is an estimate until the pull request's own run.
  The real times go in #646.
- Every test runs once. Proof on 1 January 2027: `playwright test --list --shard=N/6` with each list gave 1,806 tests
  for Chrome and 908 for Safari over the six groups, the same as with no groups. Playwright's own rule makes this
  true for any list.
- `tools/check_ci.py` fails if a browser has no list for its number of groups, or a list of the wrong length. Tests:
  "group sizes of the wrong length or none are found for any number of groups" and "the group sizes in the make file
  fit the workflow".

## To work the numbers out again

The groups drift as tests are added. When one group is clearly slower than the others again:

1. Take the logs of the 12 browser jobs of one run, and add up the time of each test file in each size.
2. Put the files in Playwright's order (the sizes in the order of the config, then the files by name) and cut the row
   in six so that the slowest part is as quick as it can be.
3. The number of tests in each part is the list. Check it with `playwright test --list --shard=N/6`: every test once.

## Not in this step

Our own division of the files by time (about 6.6 minutes, with new code and a file of times to keep), running all
the tests once, and one build that the groups share (#646).
