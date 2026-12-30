# Keep the old quote answer, marked as old (#517)

The owner chose on 30 December 2026: "Keep it, marked as old (Recommended)". It replaces the held room and the
scroll correction: nothing above a field goes away, so nothing has to be put back.

A note above the answer says "You changed the quote", then 'Press "Check the quote" for a new answer.' It stands
in the answer's own column, after the fields on a phone, so it moves no field. The status line says it once. The
card in the chat shows it too, as the finance card does.

On a tall screen the window was centred, so a note that made it higher lifted the fields. A window with a form now
starts at the top.

## What each change does

| Change | Result, sums and message | Notes beside the lines |
| --- | --- | --- |
| A figure, a word or the VAT choice | Stay, marked as old | Each stays beside its own line |
| Another number plate | Stay, marked as old, until the next check. The car under the plate goes | Stay: they are about the car that was checked |
| A line removed | Stay, marked as old | Its note goes with it, and no other note moves to another line |
| A line added | Stay, marked as old | The new line has none |
| The figure put back | No longer marked | Unchanged |
| "Start again" in the chat | Everything goes | Everything goes |

The message cannot be confirmed or copied while it is old. A new check starts it again, and keeps words that the
person wrote, with the warning that was there before.

On a second check, the old answers stay until the sums and the MOT have both arrived, so old and new are never
mixed. A check that fails keeps the old answers.

## Tests

`QuoteTool.test.tsx` and `ToolCards.test.tsx` for each row. `quote.spec.ts` for the box that stays in place: in the
middle, near the top, two keystrokes in a tall window, and "Check the quote", also in Safari's engine.
