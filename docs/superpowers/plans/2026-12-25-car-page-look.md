# The approved look for the car page (issue #192)

**Goal:** a driver sees the answer, the faults on the car and the four checks together, and asks anything else in the one chat.

The owner approved a mix of both [mock-ups](../../design-review/2026-review/car-page/NOTES.md). Most of it was on the page already. This adds the rest.

## What changes

- **Four checks under the car** (mileage, MOT, tax, ULEZ), with their dates. The separate list is gone, so each check shows once.
- **The chosen marker shows its part's name**, such as "Front brake". It shows only where it stays on the picture and covers no other marker. It gives no side, because an MOT item can name both.
- **Mileage over time** shows as a line. A drop is dashed and red. Every reading is behind "See all readings".
- **No large empty space:** the seller questions sit beside the car, and on a car with no faults the next MOT does too.
- **"Ask about this car"** is one box and three buttons: a garage quote, "I bought it and it has a fault", and a letter. They open the chat, which gets this car and does not read its records again.
- **"Copy summary"** moves to the top, beside the car's name.

**Removed:** the page's own assistant, with its purchase details form (and the price field for credit cards: the rights card says the £100 and £30,000 limits in words instead), three example buttons and draft letter. The chat, the rights card and the letter do that work now (#194). The API takes the same requests, and its answers now send people to "My rights" in the chat.

**The question and the car go to the chat in this tab's memory**, not in the address or in storage. A reload before the chat opens loses the question, and nothing else.

## Not taken from the mock-ups

- Names on every marker: they cover each other and the car on a phone.
- "Meets Euro 6 petrol standard": the petrol rule is Euro 4, so our checked wording stays.
- Each check twice, once under the car and once in a list.

## Cases and tests

| Case                                                                           | Test                                                                                                |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| A question or a card opens the chat with this car, with nothing in the address | "sends a question to the chat" and "opens the chat for" in `src/app/cases/[reg]/case-file.test.tsx` |
| The chat asks it once, also after the person comes and goes                    | "goes on with a question from the car page, and asks it once" in `src/app/page.test.tsx`            |
| The chat is already about the same car                                         | "opens a card from the car page in a conversation about the same car"                               |
| A drop, one reading, no reading, history not read                              | the mileage tests in `case-file.test.tsx`                                                           |
| The name never covers another marker                                           | "nameSideFor" in `src/lib/vehicles/defectZones.test.ts`                                             |
| 360 to 1440 px, 44 px targets, contrast in both themes                         | `e2e/case-file.spec.ts`, also in Safari's engine                                                    |
| Made-up cars, from the browser to the API                                      | "car page" in `journeys/features.spec.ts`, `sample-cars.spec.ts` and `car-card.spec.ts`              |

## Docs checked

- [`useEffectEvent`](https://react.dev/reference/react/useEffectEvent), React 19.2
- [`<Activity>`](https://react.dev/reference/react/Activity): a hidden page keeps its state, and its effects run again when it shows
- [`useRouter`](https://nextjs.org/docs/app/api-reference/functions/use-router), Next.js 16
- [Ways to meet the ULEZ standard](https://tfl.gov.uk/modes/driving/ultra-low-emission-zone/ways-to-meet-the-standard), TfL: Euro 4 for petrol, Euro 6 for diesel

## Checks

`make check`, a fresh review, then `@codex review`.
