# Browser tests in separate worktrees (#93)

One start port is easier to pass to every command than three numbers. Use `E2E_PORT` for the browser, add one for the journey page and 2001 for the journey API. Without a setting this gives the existing 3100, 3101 and 5101. The Docker browser connection already gets a free port from Docker and stays separate.

1. Test defaults, overrides, invalid input and the server identity checks in `browser-ports.test.ts`. Include an unrelated page with a successful HTTP reply, a redirect and an API using live services.
2. Keep Playwright in charge of starting and stopping servers. Refuse a busy port even if the server belongs to Kerbscope. Explain which setting to change. Before the first test check the Kerbscope page title and, for journeys, the sample API's health reply. No new public endpoints.
3. Exercise all three occupied ports, including an older build, with a test that would write a picture if reached. Check that neither a test nor a write happens. Run a full Docker check alone and two concurrently from separate worktrees. Record elapsed times, skips and retries. Check the default command too.
4. Update `make help`, working instructions and handover. No change to CI settings.

## Docs checked

[Playwright web servers](https://playwright.dev/docs/test-webserver), [global setup](https://playwright.dev/docs/api/class-testconfig#test-config-global-setup) and [reporter errors](https://playwright.dev/docs/api/class-reporter#reporter-on-error). Checked the installed 1.66.1 types and runner for startup order. The port check precedes server launch. The top level servers start before global setup.

## What happens before a screenshot

```text
Choose ports   >   Start this worktree’s servers   >   Check the page and API   >   Run tests
                         |                                      |
                    Busy or lost a race                   Unexpected reply
                         |                                      |
                    Stop before the first test and name the port
```

Playwright can see an open socket before the process it launched has finished starting. Its [output capture](https://playwright.dev/docs/api/class-testconfig#test-config-web-server) records the startup message from that particular Next.js or .NET process. Check for that message before contacting the server. A different worktree can have the same page title. If either server changes its startup message, check the new output before changing the patterns.

The [reporter](https://playwright.dev/docs/api/class-reporter#reporter-on-error) replaces Playwright's suggestion to reuse the server. The startup error wording and reporter order depend on Playwright 1.66.1. The test “refuses another server before starting a test and explains how to change ports” runs the installed command on a busy port. It uses a separate output directory so it cannot clear earlier browser reports.

For local checks with a chosen starting port, each suite runs two workers. A pair of worktrees then runs at most four browser workers together. With no setting or on GitHub Actions the existing worker choice stays in place.

## Local checks

With screenshot updates requested, unrelated listeners on the browser, journey page and journey API ports and a simulated older Kerbscope on the Safari port each received zero HTTP requests. All 39 screenshot files had the same contents before and after. A server that accepted a connection without announcing its own startup received no HTTP request either. A server that announced startup but returned another site's title stopped before the first test. The genuine page and sample API reached the test.
