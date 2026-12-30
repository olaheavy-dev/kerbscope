# A wait in a unit test gives back after React's effects (#536)

**Cause.** `findBy` and `waitFor` give back as soon as the page matches. React can run an effect, which often moves
the focus, in a later turn of the event loop. Testing Library waits one timer there, and on a busy computer that
timer can be due first. So the test looks too early.

**Repair.** One, in `vitest.setup.ts`: each wait ends with an empty `act`. React's `act` waits for a turn that is
queued behind React's own, and runs what it asks for. Checked in `react/cjs/react.development.js`
(`recursivelyFlushAsyncActWork`) and by test.

**Proof.** `src/testing/lateEffect.test.tsx` makes the effect late on purpose. It fails each time without the
repair. A page that always takes the focus fails both "stays in the box" tests of the tour.

**The other checks of the focus.** Each was read: after a wait they are covered by this repair, and the rest follow
an `act`, which runs effects itself. So no test changes and no lint rule.
