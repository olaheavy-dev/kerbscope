# Unit tests that wait for a late step back

**Issue:** #553. **Goal:** a unit test of the chat page starts clean, also on a slow computer.

**The fault.** "Start again" and a closed window ask the browser for a step back, and it takes that step a moment later. All tests of a file share one window. The setup of `page.test.tsx` waited a fixed 10 milliseconds for the step. In the merge queue of #552 that was too short: the step landed in the next test and hid its chat.

**The repair.** `finishSteps` in `frontend/src/testing/` waits for a step and not for a time. It adds a step of its own and waits for the browser to leave it. jsdom drops the older steps when one is added. `page.test.tsx`, `tour.test.tsx` and `useChatStep.test.tsx` call it before each test. No code of the app changes.

**The proof.** `finishSteps.test.ts` keeps the computer busy at the moment that counts. A fixed wait of 0 or 10 milliseconds fails it each time.
