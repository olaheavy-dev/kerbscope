# The focus is kept (#409, #413 and #417)

**Goal:** a quick person never loses the text cursor. Words that they type while a car is checked stay in the box, and a press on a button that has just appeared still goes to the right field.

## What was wrong

- **Fields that come next (#413):** the letter, the rights questions, the quote and the message to the garage each kept the next field in a ref (a value that React does not draw from), and emptied it after every drawing. A press right after a drawing set the ref before React ran the waiting effect of that drawing. The effect found no field and forgot the wish.
- **The question box (#409):** the box moves to the bottom with the first car. It kept the cursor only when its words had changed, so a person who had gone into the box and not typed yet lost it.

- **Safari on a Mac (#417):** a pressed button gets no focus there. The window around the form gets it, and our rule took that for a person who had moved on. So the answer about their rights, the checked quote, a changed comparison and the thanks under an answer never got the focus.

## What we build

- **`isBusyElsewhere` in `frontend/src/lib/focus.ts`** gets the element that had the focus at the press. A focus that is still there, around the form, is not "elsewhere". A person who goes there later, for example to read on, is.

- **One small hook, `frontend/src/lib/useFocusNext.ts`,** for all four. The wish is state, so it belongs to the drawing that shows the field. An earlier effect cannot use it up. A field that does not come with its drawing never takes the focus later, and coming back to the page does not move the focus again.
- **`checkCar` in `ChatPage.tsx`** listens to the box while a car is checked. A new focus, a press on the box, or a key that writes or moves something means that the person went into the box, so the box keeps the cursor. After Enter alone, the focus goes to the result, as before.

No words and no pictures change.

## Tests

| Criterion | Test |
| --- | --- |
| A press as the button appears goes to the letter's first field | `RightsLetter.test.tsx`, "goes to the letter's first field when it is started as soon as the answer appears" |
| The same for the questions | `RightsTool.test.tsx`, "goes to the first question when the person changes the answers as soon as they can" |
| The same for a new line of a quote | `QuoteTool.test.tsx`, "goes to a new line that is added as soon as the answer appears" |
| The same for the message to the garage | `QuoteTool.test.tsx`, "goes to the message when it is written as soon as the answer appears" |
| A field that never comes does not take the focus later | `useFocusNext.test.tsx`, "gives no focus to a field that did not come, also when it comes later" |
| Coming back to the page does not move the focus | `useFocusNext.test.tsx`, "does not move the focus again when a person comes back to the page" |
| Words typed after going into the box are kept, for a first and a second car, with the button and with Enter | `e2e/focus-is-kept.spec.ts`, "words typed after going into the box are kept" |
| A key that writes nothing, such as Ctrl, does not count as going into the box | `e2e/focus-is-kept.spec.ts`, "a key that writes nothing does not count as going into the box" |
| The window around the form is not "elsewhere" (#417), and other places still are | `lib/focus.test.ts`, `CompareForm.test.tsx`, `RightsLetter.test.tsx`, `HelpfulRow.test.tsx`, and `rights.spec.ts` and `compare.spec.ts` in Safari's engine directly on a Mac |
| After Enter or the button alone, the focus goes to the result | `e2e/focus-is-kept.spec.ts`, "the focus goes to the result when the person only started the check" |

The unit tests press from a `MutationObserver`, which runs as soon as the button is in the page. An older letter test did this too, but it looked for the button's old name, so it no longer tested a quick press. The new one replaces it.

## Other places with a waiting focus, checked

- `HelpfulRow.tsx` forgets its wish only when the field is there, so a quick press keeps it.
- `ChatPage.tsx`, "Start again": its effect waits until the conversation is empty before it uses the wish.
- `QuoteTool.tsx` also keeps the place of a field on the page after every drawing, but in a layout effect, which never waits.
- `CompareForm.tsx`, `AnswerDetails.tsx` and `CompareCard.tsx` keep no wish for a later drawing.

## Left as it is

- For a second car, the box is at the bottom already and does not move, so it keeps the cursor, as before.
- A person who presses Enter, goes to another app and comes back during the check counts as going into the box, because the browser gives the box the focus again. The result still comes into view.
