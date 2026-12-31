# The question box and the help panel with very large letters (#572)

**Cause.** With text of 200% on a phone of 320 or 360 px, the padding, the icons and the Ask button double too. The
button then left between 0 and 69 px for the question. The same edges and icons pushed words out of their boxes in "Talk
to a person", "Is a record wrong?" and the safety recalls.

**Change.** Nothing changes at normal text size.

- **The question box.** When it is narrower than 17.5rem, the button goes to the next line, as at the start of a chat. The
  blue strip and the edges are smaller, so that a whole number plate shows in letters of double the size. The buttons
  above the box are less high, but never less than 44 px. The bar at the bottom grows by about 50 px, and the page keeps
  room for it at each size of text. So a whole plate also shows at 125%, a size that many phones offer.
- **"Talk to a person" and "Is a record wrong?".** When a panel is narrower than 12rem, its edges and its icons are
  smaller. The title of a row goes under the row's two icons.
- **The safety recalls.** The words go under the icon when their longest one does not fit beside it, as in #530.

The sizes are [container queries](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries):
a part changes when its own box is narrow for the size of the letters. At 100% on a phone of 320 px, the question box is
18rem wide and the narrowest panel is more than 13rem, so neither changes.

**Not in this change.** The quote, rights and finance cards themselves keep their files as they are. Their words stay
inside, which the new test checks.

**Tests.** `frontend/e2e/large-text.spec.ts`, in Chromium and in Safari's engine, at 320 and 360 px with 200% text: at the
start, after a car, with the help for each place, with the recalls, with the three cards that start a check and after a
rights answer. Each one checks that a number plate fits in the box at full size, that no word is broken in the middle
(two places are known, #608), that no word, button or box leaves the box around it, and that the page does not scroll sideways. All stored pictures at
100% text were compared with no allowance, before and after: no difference from this change. The one picture at 200% text,
`page-large-text-mobile.png`, is new, because the box and the buttons at the start changed there on purpose.
