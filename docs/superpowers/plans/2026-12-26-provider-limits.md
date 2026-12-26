# Stay inside the DVLA and DVSA request limits (issue #277)

**The limits (from #256), for all visitors together:** DVLA allows 2 requests a second. DVSA allows 15 a second on average, bursts of 10, and 500,000 a day.

**What changes:**

1. **Turns.** DVLA has 2 turns and DVSA has 10. Each request takes one, and the turn is free again a second after the answer came. So more than the limit can never arrive within one second, even when a new connection is slow. A retry takes a turn too. The cost: if DVLA answers slowly, fewer requests go out.
2. **A short line.** Nobody waits more than 4 seconds for a turn, and when six people already wait for DVLA, a new person hears it at once. For a DVLA check they see "We cannot check this car just yet. Wait a few seconds, then try again." The words are also true when DVLA is slow and holds both turns. If only DVSA is busy, the car still shows and the page says that its MOT history was not checked, as today.
3. **"Slow down" means stop.** After a 429 answer, no request goes to that provider for the time it gives, or for a minute if it gives none. People who already wait stop too. The time has no upper bound, because the provider decides. The log says how long it is, and a restart clears it.
4. **One request for one plate.** Checks of the same plate at the same moment share a request. It runs to its end even when the first person leaves.
5. **Unknown plates** are remembered for 10 minutes. The time is short because a new car can appear in the records at any time.
6. **One log line an hour** with requests, and one when the app stops: how many were sent that day, how many were asked for in the busiest second (retries count, and a burst across two seconds reads low), how many waited and how many were refused. It never holds a plate. DVLA needs these figures if we ask for a higher limit. A restart starts the count again. Answers from our own store are not counted yet. Someone who leaves the line counts as waited only.

**What it does not do:**

- **One visitor can still use up the line for everyone.** A limit per visitor needs to know who the visitor is, so it is in #62, which comes before launch.
- **The turns live in one running copy of the API.** A second copy would double the requests. Launch uses one copy.
- **The daily DVSA limit is counted, not enforced.** It is 500,000 requests in a day, about 6 a second all day long. Our store holds 4,096 cars, so a car can count more than once. If we ever reached it, DVSA's "slow down" stops us.
- **A DVSA sign-in** goes to Microsoft and does not count toward the limit.

## Cases and tests

`ProviderTurnsTests.cs`: a slow first connection, a long line, a pause with and without a time, a shorter pause, someone who already waits, the log, a shared request whose first person leaves, a failure that is not kept, an unknown plate. `ProviderErrorTests.cs` (acceptance): 30 different cars at once never send DVLA three requests within a second, and nobody is told "could not find". 25 MOT histories, each asked for twice, make 25 requests and never 11 within a second. After one 429 from either, another car sends nothing.

No new package: the rule is small, and .NET's own limiters count when a request leaves, not when its answer came, so a slow connection can pass the limit.

## Docs checked

- [Rate limit an HTTP handler in .NET](https://learn.microsoft.com/dotnet/core/extensions/http-ratelimiter): a handler that limits requests before they leave.
- [HTTP resilience](https://learn.microsoft.com/dotnet/core/resilience/http-resilience): the retry handler, which must sit outside the turns.
- [Handler lifetime](https://learn.microsoft.com/dotnet/core/extensions/httpclient-factory): the factory replaces its handlers, so the turns live in a singleton.

## Checks

`make check`, ReSharper, a fresh review, then `@codex review`.
