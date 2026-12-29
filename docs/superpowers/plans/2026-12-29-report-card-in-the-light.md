# A report card worth sharing: "In the light" (#384)

**Goal:** the picture that a person saves is good to look at and easy to read as a small picture in a message. It shows the car, the answer and the main facts.

**Choice:** three drawings were made: today's card, "Answer and four facts" (A) and "In the light" (B). The owner said "You choose, I review (Recommended)" on 29 December 2026. B was chosen, because it looks like our logo and reads well when it is small.

## What changes

1. **The short card** is new. The chat shows it, and "Save as a picture" saves it: our logo, the car in the logo's beam on royal blue, its name, fuel and colour, the answer with the items that it asks about, each fact with its source and day, what we did not check, the day of the check, and the notes on sample data and the licence.
2. **The whole report** stays in "View details" and in the PDF, with the new top. It keeps the tester's full words, the questions for the seller and the mileage line.
3. A line under the buttons says which file is which.

One set of words feeds the page and both files: `lib/reportCard/card.ts` writes them, `ShortReportCard.tsx` and `ReportCardView.tsx` show them, and `draw.ts` draws them. The beam is the logo's own shape (`LOGO_BEAM` in `Logo.tsx`), made large by `lib/reportCard/hero.ts` for the page and the picture. There is no second copy of the shapes.

## The source of each fact

The drawing said "DVLA, read 29 December 2026" for most facts. The code knows more than that, and in one place less.

| Fact | Source on the card |
| --- | --- |
| MOT validity | The record that gives the last day: DVLA, the DVSA test, or both. Both when they disagree, when a fail came before the pass, or when there are no tests |
| Last MOT result, and a good mileage | "DVSA test" with the day of the test |
| Failed test | "DVSA test" with its day. Two days when there are two |
| A mileage drop | DVSA. The words give both readings with their days |
| Tax, export | DVLA |
| ULEZ | "Worked out from DVLA's record", or "(ULEZ worked out)" when it shares a line with the tax, because our code works it out from the fuel, the Euro number or the age |
| Recall | DVSA |
| MOT history that we could not read | None, because there is no record |

- **"Checked on", not "read".** The API gives one time, the older of the two reads. So the day is the same as "Checked on" on today's card.
- **A record that is not live says so** beside its name, in the words of the MOT answer: "(test data)", "(sample data)" or "(source not known)". When everything is sample data, the last line says it once.

## What is only in the whole report

- the tester's own words, and the word "Advisory" when every item of the last test is one (the fact then says "to watch"). An earlier failed test always gives the grades
- "This also came up on (date)"
- how many tests the car passed, its miles a year, and the mileage line
- the day that tax is due, when that day is still to come
- why ULEZ is not known (the card says "Check with TfL")
- which pins are on the side that you can see best
- the questions for the seller

`short.test.ts` holds this list for the sentences of each check, and fails for a sentence that is on neither.

## Decided for the cases that were not drawn

- **Many items:** six at most, the worst first. Then "6 more items are not shown here: 6 advisory." A count gives each grade, so a serious item is never missing without a word.
- **Items stand under the answer** when it is about them. When it is about the mileage, a recall or an earlier fail, they stand beside their own test.
- **Numbers** are the same as in the whole report, so the worst item can be number 5. Only items on the card have a pin.
- **"Tax does not come with the car."** stays on the card, in fewer words, because a "Good" beside "Taxed" could mislead a buyer. The drawing did not have it.
- **A long name** gets smaller letters, and the blue panel grows with it. White words never reach the light.
- **A very narrow card, or very large letters:** the car goes under the words, the icon stands above the answer, and a result goes under the name of its fact. The buttons stand beside the card only where both have room.
- **The usual hatchback,** for a small car that we have no drawing of, has a cream floor and three coloured dots. On the beam they look like a patch and like faults. The card uses a copy without them (`assets/vehicles/hatchback.webp`), made from the same picture with `sharp`, which Next.js already brings. All 20 other cars were looked at on the beam and stay as they are.
- **The number plate** has a thin white edge, because its blue part has the colour of the panel.
- **Neutral answers** have the "not known" icon, not the warning shield.
- **The file name** has at most 80 letters of the car's name.

## Acceptance criteria and their tests

| Criterion | Test |
| --- | --- |
| One clear answer, the car, the plate, the main facts and the logo | `report-card-chat.spec.ts`, pictures of the screen and of five saved cards |
| Each fact keeps its source and day, and the card says what we did not check | `short.test.ts`, "gives each fact ... its own source and day" and the tests of the MOT's source |
| Nothing that matters is lost | `short.test.ts`, "has every fact and warning of the whole report", over more than 5,000 made cars |
| The plate is off at first, and is nowhere in the picture, its name or its data | `ShortReportCard.test.tsx` "the number plate", by letters and digits only, because a file name has hyphens; `report-card.spec.ts` (journey) reads the bytes of the file for every sample car |
| The card on the screen and the saved picture are the same | `ShortReportCard.test.tsx` compares their words, in order, and the colour of the answer's panel. The journey does it in a real browser for every sample car |
| Clean, faults, many faults, a drop, no MOT, no answer from DVSA, long names, unknown make | `testing/cars.ts` has each one, and both tests above use them all |
| The owner reviews pictures | Phone and laptop, light and dark, given with the pull request |
| Contrast | `tokens.test.ts`: white on the blue is 8.5 to 1 (light) and 5.4 to 1 (dark). White on the light would be 1.3 to 1, so `ShortReportCard.test.tsx` and `report-card-chat.spec.ts` check that no white word touches it |
| 360 px, 200% letters, forced colours, reduced motion, 44 px | `report-card-chat.spec.ts`. "Every word can be read" finds words that a box cuts or that lie on other words, at 320, 360, 390 and 1280 px, with letters at 100% and 200% |
| A journey saves the picture | `journeys/report-card.spec.ts` |
