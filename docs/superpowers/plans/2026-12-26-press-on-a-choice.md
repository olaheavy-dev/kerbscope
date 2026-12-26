# A press on a choice near the bottom bar (issue #250)

**What was wrong:** in the chat, a mouse press on a choice near the bottom of the screen could choose nothing. The press gives the choice the focus. Our code in `ChatPage.tsx` then moved the page on the next frame, to keep the focused field clear of the bar. The button came up over another line, so the browser did not send the click to the choice.

It was noticed in Safari's engine, because a test failed there now and then. With a press as long as a person's, it happened every time in Chrome's engine too.

**What changes:** the page does not move for a mouse press on a radio button or a checkbox. It still moves for every other field, and for a choice that the keyboard reached (`:focus-visible`).

## Cases and tests

| Case | Test |
|---|---|
| A slow press on a choice at the bottom edge chooses it, and the page does not move | `home-workspace.spec.ts`, Chromium and Safari |
| Every card at 844 x 390, which failed now and then | the same file |
| Going back up to a date with the keyboard keeps it clear of the top bar | the same file |
| Going through a quote with the keyboard keeps each field clear of the bars | the same file |

## Docs checked

- [MDN: `:focus-visible`](https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible): browsers decide by their own rules, usually for the keyboard and for a text box. In Chromium it was not true for a date field reached with Shift+Tab, so only the choices use it.
- [MDN: click event](https://developer.mozilla.org/en-US/docs/Web/API/Element/click_event): if the button goes down on one element and up on another, the click goes to the nearest element that holds both.

## Checks

`make check`, a fresh review, then `@codex review`.
