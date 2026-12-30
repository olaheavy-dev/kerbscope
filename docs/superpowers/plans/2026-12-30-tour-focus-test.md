# The tour test waits for the focus (#531)

**Cause.** The page moves the focus in an effect, which runs after the result is on the page. The test looked in
between. Measured: when the result arrives the focus is on the body, and a moment later on the new turn. Only the
test is early. The page cannot miss the focus: the effect always runs after the result is drawn.

**Change.** In "Close, in the middle of a car check", `finish()` lets the effects run, and the test that expects the
focus on the result waits for it. The two tests that expect the focus to stay in the box now also look after the
page has had its turn to move it. The other focus checks in the file follow a press, which runs effects at once.

**Proof.** The file passes 20 times in a row on a busy computer.
