# The finance card as a road (issue #551)

**What changes:** the finance card gets the look that the owner chose, and the replies to a hello and to a question about something else get a "Finance offer" button. The owner's answers and the pictures are in the [design notes](../../design-review/2026-review/finance-road/NOTES.md).

No figure, sum or rule changes. The words on the finance card stay as they are, with two exceptions: when payments are made, "Paid so far" and its amount stand under "Halfway point", in the words of the window, and one monthly payment is no longer called "1 payments" or "all 1 monthly payments".

## The card before a check

- The drawing has three signs beside our road: the deposit, the monthly payments and the car at the end. There are no figures yet, so the steps are equal.
- It stands beside the words, or above them on a phone, as on the quote and rights cards. A half-filled form, a wait, a wrong figure and an error have no drawing.

## The card with a result

- The answer stands on our blue. Under it is the agreement as a road, from left to right in the order that it is paid.
- **True lengths.** Each part of the road is as long as its amount in the total: the deposit with the dealer's contribution, the monthly payments, and the final payment with the fee. A part without an amount does not exist. No part is made longer so that it can be seen.
- **Paid.** The road is white up to the amount that is paid so far. A missed payment is not paid, so it stays blue. The car's place shows the same thing without colour. It goes from the start of the road to its end in even steps, so the end of the white part is always under the car.
- **Colour.** The unpaid road has its own colour, `scene-stretch`. It has a contrast of 3 to 1 or more with the road around it and with the white part. `tokens.test.ts` measures both.
- **Halfway.** A mark and a dial under the middle of the road.
- **Signs.** Each sign has the icon of its line below. The post always stands on its own part. `layRoad` in `lib/finance/road.ts` puts a sign over the middle of its part, and moves it only when it would touch another sign.
- **No sign** when the part is narrower than a post on the narrowest road, or when there is no room for every sign. Then the shortest part loses its sign first. Its line below still names the amount.
- **The car never covers a sign or a post.** The signs stand behind the road, and the car drives on it, lower in the picture. This is true for every amount, so there is no case to look after.
- Sizes in the drawing are in px, so very large letters leave the road its room.
- A screen reader skips the drawing. Nothing moves.

The owner's picture had the car at the height of the posts, where it covered one with 22 payments made. That is why the car now drives lower.

## The two replies

- "Finance offer" comes after "A garage quote", as on the home page. It opens the finance card and asks no question.
- The width of the card decides how the five buttons stand, not that of the screen. In the reply to a question about something else, a wide card has two and then three, which fill both lines, as in the reply to a hello. A narrow one has two by two under the first, or one below another.
- The four topics that show when the AI cannot choose do not change, because finance is not a topic that the server can answer.
- The reply to a question about something else says the owner's new sentence (`OffTopicReply`).

## Tests

| What | Where |
| --- | --- |
| Lengths, places and missing signs, with made-up amounts of every size | `lib/finance/road.test.ts` |
| Which card has which drawing, and that a screen reader skips it | `FinanceCard.test.tsx`, `lively-cards.test.tsx` |
| At 320 to 1440 px, also with letters twice as large: nothing touches, nothing is cut off, 44 px, axe | `e2e/finance-road.spec.ts` |
| How each state looks, in light, in dark and on a phone | `e2e/finance.spec.ts`, `e2e/scope.spec.ts` |
| The new sentence, and both replies with five buttons | `ScopeApiTests.cs`, `AgentOrchestratorTests.cs`, `page.test.tsx`, `e2e/scope.spec.ts` |
| A hello, then the finance card and a result, with the real API | `journeys/finance.spec.ts` |

The journeys run with the AI off, and there nothing can tell that "hello" is a hello: the page shows the four topics. So the journey goes on with the "Finance offer" button of the question bar. The button in the reply itself is tested in `e2e/scope.spec.ts`, where the reply is prepared, up to a result.
