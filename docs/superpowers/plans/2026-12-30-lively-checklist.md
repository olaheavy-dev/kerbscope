# The viewing checklist and the reply to a hello (issue #515)

**What changes:** the viewing checklist gets a blue road with a car that drives on with each check, and larger text. The reply to a hello gets a drawing and four buttons. The owner's choices and the pictures are in the [design notes](../../design-review/2026-review/lively-checklist/NOTES.md).

## The viewing checklist

- A blue band has "2 of 7 done." in large text, and a road with one post for each check.
- The posts fill from the left by number. They do not say which checks are done, because the list below does. The car stands after the last finished post.
- One post needs 2.5 times the size of the text. Without that room, each check is a simple mark on the road. This depends on the number of checks, the width and the size of the text. A car can have a check for each fault of its last MOT, so there is no fixed maximum. The tests use 40 faults.
- The car moves smoothly, and at once for a person who asked for less motion.
- The text of a check is 18 px and its reason 16 px. A finished check has a pale blue panel.
- The line "2 of 7 done." is still the status that a screen reader says after each tick. The drawing is hidden from it.

## The reply to a hello

- The drawing has a number plate with blocks in place of letters, and a speech bubble. The sentence is the title.
- The four buttons are those of the off-topic reply. They open a tool and send no question. The off-topic reply does not change. Since #551 both replies also have "Finance offer" ([plan](2026-12-31-finance-road-card.md)).

## Tests

- `ViewingChecklist.test.tsx` and `page.test.tsx`: the count, the order, the room and the buttons.
- `e2e/viewing-checklist.spec.ts` and `e2e/scope.spec.ts`: 320, 360, 390, 768 and 1440 px, each with text of 100% and 200%, and pictures in light, dark and on a phone.
- Journey: `journeys/similar-cars.spec.ts` ticks a check of YP17 KRI, closes the window and opens it again. The journeys run with the AI off, and only the AI can tell that a message is a hello, so that reply has no journey.
