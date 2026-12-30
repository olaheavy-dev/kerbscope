# The first guide, "What each MOT result means", and the list of guides (#292)

**Goal:** a person who asks "The car had an advisory. Is that bad?" finds the answer on one page, with an official source for each fact, and goes on to check a car in the chat.

The layout is Direction A of the [mock-ups](../../design-review/2026-review/guides/NOTES.md). The owner approved the layout and the words on 29 December 2026, so this work copies the words and changes none.

Later that day a review found places where the words were less complete than the official pages. The owner answered each one, and the [notes](../../design-review/2026-review/guides/NOTES.md#owner-decision) hold the new words and the answers.

## What we build

- **`/guides`:** the list. It shows only guides that exist, so today it is the design's "list of one": one wide card with the four shapes. The texts of #293 to #296 are not there. The headings "Before you buy" and "After you buy" come with the second guide.
- **`/guides/what-each-mot-result-means`:** the guide. Both pages are made on the server and hold no request data. Each has its own title and description, and search engines may list them.
- **The four levels:** `FaultLevelShape` draws a shape for each level, always beside its word. Major gets its own colour token, `status-major`, because the design has an orange that the site did not have.
- **The two warnings in the short answer:** a red octagon for Dangerous and an orange triangle for Major, always in view. The detail for Major is behind the site's info button. The owner: "Can't we use icons like warning or danger colored yellow and red in addition to the info tool tip".
- **The contents list:** beside the article from 1080 px, and it stays there while the person reads.
- **The number plate box:** `GuidePlateForm`, the only part that runs in the browser. It uses the site's `PlateInput`, whose field has no name, so a browser can never put it in an address.
- **The hand over:** `handoff.ts` gets one more request, `{ topic: "Check", plate }`. It stays in this tab's memory, is read once and is too old after 30 seconds, like the others. The box is emptied at the same time. The chat then checks the car as if the person had typed the plate there.
- **How people get there:** a "Guides" link in the header, as in the design. In one row there is room for it from 768 px. On a phone and a small tablet it is hidden, as "Your rights" is on a phone. The footer of every page has a "Guides" link too, so a phone also has a way there.
- **Traces:** the two new addresses join the list of paths that a trace may show. Any other path under `/guides` is still replaced.

## Tests

| Criterion | Test |
| --- | --- |
| Each fact has its official link and the date | `guides.test.tsx`, "links each fact to its source" |
| The words are the approved ones | `guides.test.tsx`, "says exactly the approved words", which reads them from `direction-a.html` |
| The list shows only guides that exist | `guides.test.tsx`, "lists only the guide that exists" |
| Both warnings about driving are in view, and only the detail is behind the button | `guides.test.tsx`, and pictures of the box, closed and open, in `e2e/guides.spec.ts` |
| A second press while the chat opens does nothing, and Back shows no error | `e2e/guides.spec.ts` |
| A plate from a guide takes the place of one whose check failed, never of a question | `page.test.tsx` |
| A title and a description, and search engines are not refused | `guides.test.tsx`, "has a title and a description" |
| The plate opens the car check, and is in no address or storage | `guides.test.tsx`, `e2e/guides.spec.ts` and `journeys/guides.spec.ts` |
| An empty box says what is needed. A failed check keeps the plate in the chat's box, with "Try again" | `guides.test.tsx` and `page.test.tsx` |
| Enter before the page is ready does not lose the plate | `e2e/guides.spec.ts` |
| No sideways scroll from 360 to 1920 px, 44 px targets, large text | `e2e/guides.spec.ts`, in Chromium and in Safari's engine |
| axe, the CSP and pictures in light, dark and phone | `e2e/pages.spec.ts`, and pictures at 390, 768 and 1440 px in `e2e/guides.spec.ts` |
| Whole journey, with the made-up car YP17 KRI | `journeys/guides.spec.ts` |

## Left as it is

- A link inside a sentence is not 44 px high: with links on lines that follow each other, the larger areas would lie over each other. [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) allows this for links in a sentence. Each one is still 24 px high.
- The chat does not link to the guide yet (#297 says that it can).
