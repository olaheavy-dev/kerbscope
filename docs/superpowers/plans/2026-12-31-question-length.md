# Keep the end of a long question (#634)

[The buyer report](../../reviews/five-buyers.md) shows what happened when a price came last. The browser cut the question to 1,000 characters as it went into the field. The test for typing past the limit also failed before this change.

1. Keep the full draft in the question box. Skip the number plate checks on text that is already too long.
2. Use the existing 1,000 character limit for submission. Show the warning, connect it to the input and block both Enter and the button until the draft fits.
3. In `frontend/e2e/early-typing.spec.ts`, type across the limit, replace a selection at 999, 1,000 and 1,001 characters, then check the exact message sent after correction. Use the sample car conversation in `frontend/journeys/conversation.spec.ts` (YP17 KRI and MK15 CLI) for the ordinary chat.

## Browser evidence

The two pictures show the same attempt to type two question marks after 999 characters. The first box kept only one. The second kept both.

| Before | After |
| --- | --- |
| ![The last character disappeared](../../reviews/question-length/q-before.png) | ![Both question marks and a warning](../../reviews/question-length/q-after.png) |

I also used the clipboard in an isolated Chromium browser on desktop and mobile. At 999 and 1,000 characters the button stayed enabled. At 1,001 and 1,056 the full text stayed in the field and the button was disabled. [The phone picture shows the price and warning](../../reviews/question-length/real-mobile.png).
