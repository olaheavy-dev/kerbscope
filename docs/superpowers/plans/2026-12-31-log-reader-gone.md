# A log that nobody reads (#502)

**Cause.** When the reader of the log has gone, a write fails later, as an "error" event of the stream. `guardConsole`
(#396) writes with no listener for it, so Node.js raises an uncaught exception, Next.js writes that to the log, and so
on without end.

**Change.** One helper, `frontend/src/lib/write-quietly.ts`, listens around each write as Node.js's own console does.
The guard on the console and the line about an error (#266) both use it.

**Tests.** A unit test writes to a closed stream through each way of the guard. A browser test starts the built
server, closes its output, makes one call to an API that is not there, and measures less than 1 s of processor time in
the next 10 s.
