# Case and retry clocks (#580)

The API had a clock for the time of the question but both stores used the computer's time for the save. Before the change four cases in `OtherAnswers_AreSavedAsTheyWereShown` recorded the wrong day. Both stores now take the API's clock. The original question keeps its earlier time.

In `RateLimit_IsPassedOnAtOnce_WithoutSendingMore`, a stand-in asked for a retry 90 seconds ahead of the test clock. The API fell back to 60 seconds. Both provider clients, token requests and the shared queue now use the supplied clock for absolute dates. Relative waits and the system clock default stay the same.

The [plan](../superpowers/plans/2026-12-31-store-clocks.md) lists the checks. `DatabaseAccessTests` and `VehicleCaseMemoryStoreTests` compare exact saves. `ProviderErrorTests` and `ProviderTurnsTests` cover absolute, relative and expired waits.
