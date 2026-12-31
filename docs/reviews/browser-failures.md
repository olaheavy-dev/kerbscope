# Two browser failures (#237)

Checked on 31 December 2026, starting at `f83c88b4`.

## The phone picture

The [original run](https://github.com/olaheavy-dev/kerbscope/actions/runs/51872665474) reported a page 50 pixels taller than expected (#237). There is no saved failure picture to show what moved. [#372](https://github.com/olaheavy-dev/kerbscope/pull/372) removed the case page and its pictures. The old addresses now redirect to the home page in [next.config.ts](../../frontend/next.config.ts). The old comparison no longer runs. Its cause remains unknown.

## The landscape tap

The [iPhone log](https://github.com/olaheavy-dev/kerbscope/actions/runs/51876910839) says “checkbox”, but the element was the Hire purchase radio button. The test had already selected the dealer and filled both date fields. Playwright reported a completed click and then found the button unchecked. The retry passed. This does not tell us why selection failed.

[The fix for #250](../superpowers/plans/2026-12-26-press-on-a-choice.md) explains one way this could happen. Focusing the choice could scroll it away between pressing and releasing the mouse button. The [slow press regression test](../../frontend/e2e/home-workspace.spec.ts#L607) puts the same choice at the bottom edge, holds the button down and checks that the choice stays in place and becomes selected. I ran “a slow press on a choice” without retries. It passed on all three Chromium and both WebKit profiles. The original log cannot confirm whether that movement happened then.

The [current test](../../frontend/e2e/home-workspace.spec.ts) opens the rights window after a sample car check and a quote. It still checks that radio button and waits for the result. I ran it on the production build with sample replies, without retries.

```sh
make build-frontend
E2E_PORT=7300 pnpm --dir frontend e2e:docker --config playwright.safari.config.ts home-workspace.spec.ts -g 'every card and its window fit at 844 x 390' --workers=1 --trace=on --repeat-each=5 --retries=0
```

All five runs on each WebKit profile passed at 844 by 390. These are desktop Safari and iPhone profiles in the Linux image. I left the interaction, checks and timeouts alone.

## What a future failure leaves

In a temporary mobile Chromium test I made the first attempt fail and the retry pass. Before the change the folder contained a trace and error context. After enabling [Playwright failure screenshots](https://playwright.dev/docs/api/class-testoptions#test-options-screenshot), it also contained `test-failed-1.png`. A deliberate mismatch against a copy of the home picture produced the expected, actual and difference PNGs too. I removed the probes and the copy. The normal mobile home comparison and both landscape profiles passed with capture enabled.

In the CI run summary, look for a download named `browser-<suite>-<job index>-attempt-<run attempt>`. The [workflow](../../.github/workflows/ci.yml) uses [upload-artifact](https://github.com/actions/upload-artifact/tree/v7.0.2) to keep those four kinds of pictures for seven days, even when a retry passes. It skips cancelled jobs and ignores empty matches. Traces, error text and ordinary card downloads are outside the file patterns. A failure before the browser opens may leave no picture. The local tests checked file creation. A hosted run with a failure is needed to verify the download.
