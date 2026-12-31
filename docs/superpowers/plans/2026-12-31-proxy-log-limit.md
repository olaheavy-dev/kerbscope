# The proxy's line for an API that it cannot reach (#503)

**Cause.** `forward` (`frontend/src/lib/api/proxy.ts`) printed the reason for each failed call, with no limit.

**Change.** The reason keeps its place in the log, because the line of #266 does not say why. It now goes through the
limits of `frontend/src/lib/errors/log.ts`, in the server's own count: the same reason once a minute, 5 lines for one
visitor and 30 in all. So an outage still gives at least one line a minute. It builds on #502.

**Tests.** Unit tests for the limits, and one that makes 20 calls from one visitor to an API that is not there.
