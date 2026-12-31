# The answer card and the clock of the test (#493)

**Cause.** `KerbscopeAgentHarness` read the computer's own clock for its events, its tool receipts and the day of the
answer card. The rest of the API takes the registered `TimeProvider`.

**Change.** The harness takes the `TimeProvider`, in the same way as `CarVerifierMcpTools`, and uses it in all those
places. The live site is the same, because both clocks are the same there. The two persistence stores and
`GovUkRequest` still read the computer's clock.

**Tests.** `HarnessClockTests`: the card the day before the last day of a sample car's MOT, on that day and the day
after; the card at 23:30 UTC on a last day in British Summer Time, when the UK is already on the next day; the time of
each event and tool receipt; and a check that no source file in `Kerbscope.Agents` reads the computer's own clock.
`HarnessClockApiTests`: the running API gives the harness the registered clock. `AiRecordingTests` keeps its day in
2090, because its recordings hold that day.
