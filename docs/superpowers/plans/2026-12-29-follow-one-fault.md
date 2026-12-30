# Follow one fault, under the chat (#375)

**Goal:** a new visitor sees in pictures what Kerbscope does with one MOT fault: the tester's words, the part on the car, what the grade means, what to ask, and what we do not check.

**Starts from:** `feat/say-it-once` (#373), and keeps its words.

**Approved pictures:** [mock-ups and notes](../../design-review/2026-review/home-one-fault/NOTES.md). The owner chose "Version 1, today's car (Recommended)", then "Yes, build this (Recommended)" on 29 December 2026.

**Rules that stay:** the chat is first and its first screen does not change. No plate, make or model is named. Green is not used, because green means only "checked and good".

## What changes

1. **The car at the top is the example.** A changed copy of our own Fiesta picture (`example-car.webp`) marks only the front left brake disc, in amber. The spring, the calliper and the drive shaft are gone. The other screens keep the first picture.
2. **Four steps under the chat** (`FollowOneFault`). The server makes them, so they add no code that the browser must run.
3. **One line joins the steps** (`FaultLine`). Its code loads after the chat is ready. It measures the cards and meets their edges. When it cannot, for example with very large text, there is no line.
4. **Very large text on a phone:** the button goes under the box. Before, the box was too narrow to show or type a number plate.

## Acceptance criteria and their tests

| Criterion | Test |
| --- | --- |
| The box and its buttons are in view without a scroll, on a phone and a laptop | `follow-one-fault.spec.ts`, four screen sizes |
| The pictures go when a chat starts, with focus and scroll kept | `follow-one-fault.spec.ts` (from the foot of the page, and while typing), `page.test.tsx` |
| It says "Example", and names no plate, make or model | `FollowOneFault.test.tsx` |
| Every sentence is true | The proof below. `FollowOneFault.test.tsx` compares the grades and the question with the rules in `faults.ts` |
| Movement is gentle, stops when a person turns it off, and hides no words | `follow-one-fault.spec.ts` |
| The line meets each card from 360 to 1920 px and at 200% text, or is not there | `follow-one-fault.spec.ts` (24 widths, two text sizes), `faultLinePath.test.ts` |
| The line follows its cards when anything moves them | `follow-one-fault.spec.ts`: a late font, the notice, the error, the window height and the text size, in normal and tall windows |
| "Advisory" is marked when a person chooses their own colours | `follow-one-fault.spec.ts`, with forced colours |
| Text for screen readers, and axe finds nothing | `FollowOneFault.test.tsx`, `follow-one-fault.spec.ts`, `pages.spec.ts` |
| The picture comes after the chat, and the chat works without it | `follow-one-fault.spec.ts` (picture held back, then refused) |
| At 200% text on a phone, the box and the buttons are usable | `follow-one-fault.spec.ts`, 360, 390 and 1440 px, and the hint on one line at 360 px and normal text |
| A whole journey | `journeys/follow-one-fault.spec.ts`, with the sample car YP17 KRI, which has this fault |

## Proof for every sentence

| Words | Proof |
| --- | --- |
| "worn, pitted or scored, but not seriously weakened" | DVSA, [Anonymised MOT tests and results](https://www.data.gov.uk/dataset/c63fca52-ae4c-4b75-bab5-8b4735e1a4c9/anonymised-mot-tests-and-results), `lookup.zip` (last changed on 12 May 2025, opened on 29 December 2026), `item_detail.csv` (16 March 2023), line 13220: `rfr_id` 30335, test class 4 (cars), column `rfr_advisory_text` |
| "brake disc" | The same row has `test_item_id` 20039, which is "Brake discs" in `item_group.csv`, line 2297 |
| "Nearside front" | `mdr_rfr_location.csv`, line 14: location 25, "Nearside", "Front" |
| "Advisory" | DVSA's [user guide](https://edh-dvsa-data-gov-uk-files-prod.s3.eu-west-1.amazonaws.com/mot-testing-data-user-guide-v5.1.odt) says that this column is the "Text printed for type 'A' Test Items on Advisory Notice" |
| "MOT fail": Dangerous, Major | [GOV.UK](https://www.gov.uk/getting-an-mot/after-the-test): "Your vehicle will fail if the test result lists 'dangerous' or 'major' problems". Our rule: `explain()` in `faults.ts` |
| "Not a fail": Minor, Advisory | The same page: "You might also get a list of 'minor' or 'advisory' problems to monitor or fix in the future." The same rule |
| "Fixed rules decide." | `faults.ts` and `buyerAnswer.ts` decide what a grade means and what the answer is. `JevVerifiers.cs` does the checks |
| "AI only helps choose what to show." | `AnswerFacts.cs`: "The AI only chooses ids, so every word a person reads comes from here or from a labelled source passage". `SpecialistChooser.cs`: the AI returns one id "and no text that users see" |
| "See the fault on the car" | `DefectPicture.tsx` and `defectZones.ts` put a marker on the part that the words name |
| "Has this been checked or put right? Can I see the bill?" | `questionFor()` in `faults.ts`. The site adds the date of the test |
| Checked: MOT, mileage, tax | `OtherChecks.tsx`, from the records of DVLA and DVSA |
| Not checked: money owed, theft, write-offs | `buyerAnswer.ts` ("We did not check for money owed on the car, theft or write-offs.") and `about/page.tsx` |
| Get a check that covers all three from another company (#527) | The old pricing page said it, and `about/page.tsx` says nearly the same. The owner chose the words and the place on 30 December 2026 |

## Decided while building

- **"Money owed", not "Outstanding finance".** The first screen says "money owed on the car" just above, and so do About and Compare. "Outstanding finance" stays in the car window (#392).
- **The disc is behind the spokes,** so the picture looks like one photograph. The drawing had a flat disc on top of the wheel. No AI made the change. When the car pictures became light blue (#248), we made this one again from the new Fiesta, whose front wheel has no X-ray parts to take away.
- **Only the line moves.** In the drawing, the cards also came up as a person scrolled. A card that waits for a scroll can stay empty when code fails, so the words are always there.
- **All of the line or none of it.** A line with a missing piece looks broken.
- **The blue band uses the site's own band colour** (`brand-band`, as on About), a little lighter than in the drawing.
- **A picture that does not load** takes its label with it, and the line starts at the tester's words.

## Speed of the first screen

Measured on 29 December 2026 with production builds from before and after this change. Each figure is the middle of nine page loads in Chromium, with 1.6 Mbit/s, 150 ms delay and a processor slowed four times. The times are in milliseconds.

| | Phone, before | Phone, after | Laptop, before | Laptop, after |
| --- | --- | --- | --- | --- |
| The chat can be used | 2435 | 2450 | 2406 | 2425 |
| The car picture is there (largest paint) | 1016 | 2080 | 840 | 1992 |
| Bytes before the chat can be used | 403,080 | 407,920 | 397,134 | 401,808 |

- The chat is ready at the same time, within 20 ms. The page has about 5 KB more: its words and styles. The code of the line (2 KB) loads after the chat is ready.
- The car picture was first in the queue. It now has a low priority, as the issue asks, so it comes about one second later on a slow connection. Its space is kept, so nothing moves.
- `next/image` asked for the picture a second time when `onError` was set (30 KB). `ExampleCar` listens for the error itself, so this does not happen.
