# Browser groups of even time (#646)

## Why

With 6 groups for each browser (#656) a run took 9.3 and 9.4 minutes on 1 January 2027, and one group decided that.
Playwright gives each group about the same number of tests, in whole files and in their order, so the slow files of the phone size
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

- The estimate is 7.5 to 8 minutes for a run, in place of 9.4. The slowest group: 611 seconds of tests at the speed
  of Chrome 5/6 today (474 seconds for 813) are about 356 seconds, and 78 more, so about 7.2 minutes. A run takes
  about 0.2 minutes longer than its slowest group. And Chrome 1/6 keeps its 348 tests: it took 7.8 minutes in the
  first run of 1 January and 7.0 in the second. The last estimate for this work was wrong, so this one is an estimate
  until the pull request's own run. The real times go in #646.
- What the runs gave (pull request #659, two runs of one commit, run 53157828002): 8.6 and 8.0 minutes for a run, in
  place of 9.3 and 9.4. So the weights save about a minute, and the estimate was too low again. The reason: the time
  of a test file is not fixed. The slowest groups were Safari 1/6 (8.4 minutes) and Chrome 3/6 (8.3) in the first
  run, and Chrome 6/6 (7.8) and Chrome 3/6 (7.2) in the second, where Safari 1/6 took 6.0. The files of Chrome 3/6
  needed 611 seconds in the run that the numbers come from and 816 in the first run here, each file slower by about
  the same share. So a group is as quick as the machine that GitHub gives it, and a list cannot even that out.
  Do not work the numbers out again from one run.
- Every test runs once. Proof on 1 January 2027: `playwright test --list --shard=N/6` with each list gave 1,806 tests
  for Chrome and 908 for Safari over the six groups, the same as with no groups. Playwright's own rule makes this
  true for any list.
- `tools/check_ci.py` fails if a browser has no list for its number of groups, or a list of the wrong length. Tests:
  "group sizes of the wrong length or none are found for any number of groups" and "the group sizes in the make file
  fit the workflow".
- A test fails if `make e2e-part` no longer hands the list to Playwright: "make hands each group its sizes".

## To work the numbers out again

The groups drift as tests are added. When the same group is clearly slower than the others in several runs:

1. Take the logs of the 12 browser jobs of one run, and add up the time of each test file in each size.
2. Put the files in Playwright's order (the sizes in the order of the config, then the files by name) and cut the row
   in six so that the slowest part is as quick as it can be.
3. The number of tests in each part is the list. Check it with `playwright test --list --shard=N/6`: every test once.

## Not in this step

Our own division of the files by time (an estimate of about half a minute less, with new code and a file of times to keep), running all
the tests once, and one build that the groups share (#646).
