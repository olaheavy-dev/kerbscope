# The car card on a narrow phone with very large letters (#530)

**Cause.** The heading of the answer is an icon beside words, and its longest word cannot break. With text of 200%,
three layers of edges double too, so the word did not fit and the page scrolled sideways.

**Change.** Nothing changes at normal text size. The edges of the chat's cards, of the column that holds them and of
the answer's panel are now at most a twentieth of the screen wide (the same as before from 320 px at 100%). The words
of the heading go under the icon when they do not fit beside it. The bars that stay on the screen keep their edges.

**Tests.** `frontend/e2e/finance.spec.ts`: no sideways scroll at 320 and 360 px with 200% text, with the help under the
card closed and open, and the case that the button row test left out. All stored pictures compared with no allowance,
before and after: no difference from this change.
