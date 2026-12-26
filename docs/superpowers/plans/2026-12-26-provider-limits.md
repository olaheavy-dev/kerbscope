# Stay inside the DVLA and DVSA request limits (issue #277)

**The limits (from #256), for all visitors together:** DVLA allows 2 requests a second. DVSA allows 15 a second on average, bursts of 10, and 500,000 a day.

**What changes:**

1. **Turns.** Each request waits for a free turn, 2 a second for DVLA and 10 for DVSA. "A second" is 1.1 seconds here, because requests can arrive closer together than we sent them. A retry takes a turn too.
2. **A short line.** Nobody waits more than 4 seconds for a turn. After that the person sees "Many people are checking cars right now. Wait a few seconds, then try again."
3. **"Slow down" means stop.** After a 429 answer, no request goes to that provider for the time it gives, or for a minute if it gives none. People who already wait stop too.
4. **One request for one plate.** Checks of the same plate at the same moment share a request. It runs to its end even when the first person leaves.
5. **Unknown plates** are remembered for 10 minutes. The limit is short because a new car can appear in the records at any time.
6. **One log line an hour** with requests: how many were sent that day, the busiest second, how many waited and how many were refused. It never holds a plate. These figures are also what DVLA needs if we ask for a higher limit.

**What it does not do:**

- **One visitor can still use up the line for everyone.** A limit per visitor needs to know who the visitor is, so it is in #62, which comes before launch.
- **The turns live in one running copy of the API.** A second copy would double the requests. Launch uses one copy.
- **The daily DVSA limit is counted, not enforced.** Answers are kept for 24 hours, so reaching it takes 500,000 different cars in a day. If it ever happened, DVSA's "slow down" stops us.
- **A DVSA sign-in** goes to Microsoft and does not count toward the limit.

## Cases and tests

`ProviderTurnsTests.cs`: a full second, a long line, a pause with and without a time, someone who already waits, the log, a shared request whose first person leaves, a failure that is not kept, an unknown plate. `ProviderErrorTests.cs` (acceptance): 30 different cars at once never send three requests within a second, and nobody is told "could not find". After one 429, another car sends nothing.

No new package: the rule is small, and .NET's own limiters refill in steps, so a full bucket plus a refill can pass 2 in one second.

## Docs checked

- [Rate limit an HTTP handler in .NET](https://learn.microsoft.com/dotnet/core/extensions/http-ratelimiter): a handler that limits requests before they leave.
- [HTTP resilience](https://learn.microsoft.com/dotnet/core/resilience/http-resilience): the retry handler, which must sit outside the turns.
- [Handler lifetime](https://learn.microsoft.com/dotnet/core/extensions/httpclient-factory): the factory replaces its handlers, so the turns live in a singleton.

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
