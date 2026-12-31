# Changing a car in WebKit (#319)

**31 December 2026, revision `f83c88b4`.** The reported timeout did not recur. The [original CI job](https://github.com/olaheavy-dev/kerbscope/actions/runs/52023976139/job/160854579855) stopped before the edit. The later focus problem reported on the Mac is a different step. Neither failure occurred here. The cause of the original timeout is unknown.

## Local trace

I ran the existing comparison test on a fresh production build with the project's WebKit image, the sample replies in the test and a single worker. These are browser profiles, not physical devices.

```sh
make build-frontend
E2E_PORT=7300 pnpm --dir frontend e2e:docker --config playwright.safari.config.ts compare.spec.ts -g 'one of the two cars can be changed' --workers=1 --trace=on --repeat-each=5 --retries=0
```

All five desktop and five iPhone runs passed on the first attempt. I read the action and completion pairs in each trace. From the start of Enter to the end of the edit click took 164 to 1,495 milliseconds, rounded to the nearest millisecond. That includes the click itself.

| Step in [compare.spec.ts](../../frontend/e2e/compare.spec.ts) | Evidence in all ten traces |
| --- | --- |
| Send the first question | The submit button was enabled before typing. Enter completed. |
| Open the comparison | The click on “Change a car” inside the comparison article succeeded and the first plate was prefilled. |
| Edit | The first replacement was marked invalid. The second was accepted. |
| Finish | The Astra and Golf Life comparison had focus. Both comparison cards remained. |

## Full Safari suite

The [desktop job](https://github.com/olaheavy-dev/kerbscope/actions/runs/52990267216/job/164070792068) and [iPhone job](https://github.com/olaheavy-dev/kerbscope/actions/runs/52990267216/job/164070792087) ran on the same revision. Search the logs for “one of the two cars can be changed”. Both passed through the final focus and card count assertions. The two jobs recorded 384 and 370 passes respectively.

The current test already waits for the submit button to be enabled (#305). No trace showed a lost question or an early edit. I left the assertions and timeout intact.
