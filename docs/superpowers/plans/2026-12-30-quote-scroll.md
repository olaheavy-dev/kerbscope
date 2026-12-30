# Plan: The quote window in Safari (#432)

Measured in Safari's engine on a Mac, after a checked quote with an MOT comparison, as how far the control moved on the screen:

| Press | Desktop Safari | iPhone 15 | Chromium |
| --- | --- | --- | --- |
| "No VAT on this line" | 69 px | 532 px | 1 px or less |
| A VAT radio button | 0 px | 0 px | 0 px |

A press left the focus on the window's scroll area and not on the box. "Remove" moves the view in Safari's engine and in Chromium: the button goes and the focus moves to "Add a line" on purpose, so it is not changed here.

- Only the box changes: it tells `change()` that it was pressed, so the page keeps its place with or without the focus.
- Test: a case in `frontend/e2e/quote.spec.ts`, which runs in both engines: a press that moves no focus, with the focus in another field.
