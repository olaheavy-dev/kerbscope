# Keep the old quote answer, marked as old (#517)

The owner chose on 30 December 2026: "Keep it, marked as old (Recommended)". It replaces the held room and the
scroll correction: nothing above a field goes away, so nothing has to be put back.

A note above the answer says "You changed the quote", then 'Press "Check the quote" for a new answer.' It stands
in the answer's own column, after the fields on a phone, so it moves no field. The status line says it once. The
card in the chat shows it too, as the finance card does.

On a tall screen the window was centred, so a note that made it higher lifted the fields. A window with a form now
starts at the top.

## The rule

Each answer keeps what made it. The sums and the message are old when anything in the form differs from that. A
note under a line, and the date line above the lines, are old when the words of that line or the number plate
differ. A new price leaves them, because they are still true. An old note says "From before your change" in place
of its heading, at the same height, in grey.

A read of the MOT that is under way is not an old answer. An edit does not stop it: it shows when it arrives, with
the mark if something changed. A new check reads again.

## What each change does

| Change | Result, sums and message | Notes beside the lines |
| --- | --- | --- |
| A line's words | Stay, marked as old | That line's note is marked |
| A price, the VAT or the total | Stay, marked as old | Unchanged |
| Another number plate | Stay, marked as old. The car under the plate goes until the plate is put back | All marked, and the date line |
| A line removed | Stay, marked as old | Its note goes with it, and no other note moves to another line |
| A line added | Stay, marked as old | The new line has none |
| The figure put back | No longer marked | No longer marked |
| "Start again" in the chat | Everything goes | Everything goes |

The message cannot be confirmed or copied while it is old, and a line above the box says why. A new check starts it
again, and keeps words that the person wrote, with the warning that was there before. The card in the chat offers
no message while its answer is old, and shows a second check that runs or fails above the old answer.

On a second check, the old answers stay until the sums and the MOT have both arrived, so old and new are never
mixed. A check that fails keeps the old answers.

## Tests

`QuoteTool.test.tsx` and `ToolCards.test.tsx` for each row. `QuoteTool.old.test.tsx` mixes edits, checks, failures
and undo in 40 orders, and checks the rule after each step. `quote.spec.ts` for the box that stays in place: in the
middle, near the top, two keystrokes in a tall window, and "Check the quote", also in Safari's engine.
