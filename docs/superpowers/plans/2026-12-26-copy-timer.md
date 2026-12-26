# Stop the copy buttons' timers when the page closes (issue #307)

**Cause:** "Copy summary" and "Copy the questions" started a timer in the click handler, and nothing cancelled it. When the page closed first, the timer still ran. In the unit tests that raised "window is not defined" after every test had passed, so `make check` failed on `main`.

**Change:** the timer moves into an effect that follows the button's state, and its clean-up cancels it. The words and the times stay the same. A person who leaves the page and comes back while the label shows can see it for up to its full time again.

**Test:** `case-file.test.tsx` presses each button, waits for the label to go back, presses again, closes the page, and expects that button's own timer to be cancelled. Both cases fail without the change.

**Docs checked:** [useEffect, clean-up function](https://react.dev/reference/react/useEffect).
