# Clear words and a tidy look (#392)

**Goal:** a first-time visitor understands every heading, button and answer at once, and no screen looks unfinished.

**Starts from:** `feat/royal-blue` (#382).

**Rules that stay:** the order and the meaning of the answer rules, MOT defect words, the law, official names, and "We did not check for money owed on the car, theft or write-offs." A new sentence never claims more than the code checked.

## Words that the owner approved

| Old | New |
| --- | --- |
| When you go to see it | Viewing checklist |
| When you talk about the price | Negotiating the price |
| Before you pay, ask the seller | Questions for the seller |
| Money owed on it | Outstanding finance |
| The records behind this | Full records |
| Your ticks stay on this device. We do not get them. | Your progress is saved in this browser only. |
| Check the sums and the MOT | Check the quote |
| The sums add up | The total is correct |
| About 1 in 3 failed at first | About 1 in 3 failed their MOT first time |
| Your internet address | Your IP address |
| Not settled yet | Still to be completed |
| My rights, Rights | Your rights |
| Reg | Number plate ("Plate or question" on a phone) |
| Worth a look, but ... | Worth viewing, but ... |
| 2 things from the last MOT | 2 items from the last MOT |
| Nothing worrying on its records | No current problems on its official records |
| Nothing worrying found, but we could not check everything | No current problems found, but we could not check everything |
| A seller or garage | Free consumer advice |
| It is not part of DVLA, DVSA or GOV.UK. Their records | It is not part of DVLA, DVSA, GOV.UK or any car maker. DVLA and DVSA records |

## Smaller fixes of the same kind

| Old | New |
| --- | --- |
| Ask (3), Viewing | Questions (3), Checklist |
| Illustration: representative image, not this specific car. | An illustration, not this car. |
| Shown as: Hatchback. Change the shape | Wrong body shape? Change it (only where the site guessed the shape) |
| No advisories, minors, or failures recorded on this test. | No faults recorded. |
| 54,120 mi | 54,120 miles |
| The MOT is not valid (tile) | Not valid |
| You pay to drive there | Daily charge applies |
| Safety recall to fix / DVSA does not say | Outstanding recall / Not stated by DVSA |
| Odometer dropped from 82,400 mi (date) to 58,900 mi (date) | The mileage went down from 82,400 on (date) to 58,900 on (date) |
| a changed dial | a replaced dial |
| EURO 6 petrol/hybrid meets UK ULEZ standard (Euro 4+). | Euro 6 petrol and petrol hybrid cars meet London's ULEZ standard, which needs Euro 4 or newer. |
| GOV.UK, nidirect (three equal buttons) | Appeal an MOT result, Report an MOT mistake, Correct a DVLA record, each with its site |
| log book | logbook (V5C) |
| Message the garage | Write a message |
| Our sums; This checks the sums only. | Our calculation; This checks the arithmetic only. |
| Also on the last MOT. We did not link these to a line | Other items on the last MOT |
| VAT rules, with MOT fees at 25.4, on GOV.UK | VAT on MOT fees (section 25.4), on GOV.UK |
| Free help from a person | Talk to a person |
| It starts again at midnight. | You can check more cars after midnight. |
| Happy to help. | (left out) |
| Reading (button) | Checking |
| MOT, Last MOT (compare and report card) | MOT validity, Last MOT result |
| It passed all 2 tests on record. | It passed both tests on record. |
| can you show me the paper from the dealer? | can you show me proof from the dealer? |
| We take out the number plate; They are gone | We remove the number plate; They are cleared |
| Was this helpful? (privacy row) | Your ratings |
| Your rights (privacy page only) | Your data rights |
| There are none. We save checks and questions only for a person who is signed in... | We do not save your checks or questions. |
| About 7,514 miles a year | About 7,500 miles a year (to the nearest hundred, on every screen) |
| What was wrong? You can skip this. | What was wrong? (optional) |
| Page not found (tab) | Page not found \| Kerbscope |

## Look

1. The "Front wheels" and "Underneath" drawings go, with the code that placed pins on them. "Whole car" was one of three views, so the row of views goes too. "View in 3D" stays.
2. A car that is too new for an MOT shows "First MOT due" until the month begins. We know only the month, so from its first day the status is not known and the checklist asks for a valid MOT. It shows this with the date that `buyingPoints.ts` already works out. Without such a date, "MOT status not known" stays.
3. Our own name for a part goes from the MOT history.
4. The refund answer is pale blue. Green means only "checked and good".
5. One bar scale on the similar cars card.
6. The band on About is royal blue, with three short facts.
7. The daily limit has a calm panel, no "Try again", and shows once.
8. A fault from a failed test has the same card as an advisory.
9. One button shape and one card outline in the chat, quote and rights windows. Tick boxes and circles use the site's colours in dark mode.
10. Normal digits, except in columns of money.
11. The same number plate, with its blue band, in the bar of the chat and in the quote and letter forms.
12. On a laptop, the report card has "Ask the seller" under the answer, so the left side has no gap. The order to read stays.
13. Icon tiles are white on solid blue, from one component (`IconTile`).
14. Icons on the four "At a glance" cards of the privacy page.

## Tests

- `src/styles/clearWords.test.ts` reads every text in the code of the pages, and every text in the API's code, and fails on an old phrase.
- `buyerAnswer.test.ts` has one case for each rule, with its exact headline.
- Each look item has a unit test. The browser tests and the journeys use the new words.
- New pictures in light, dark and phone for the screens that had none: similar cars, the report card and its saved picture, the 3D view (without the moving car), "Something went wrong", loading, and the viewing checklist.
- The words that code matches on (the questions that buttons put in the chat, "#rights") stay, and the tests press the buttons.

## Left out

No sample car has an unknown shape, so the shape chooser has a browser test (`e2e/car-window.spec.ts`) and no journey.

Law or official words: 27. Other issues: 7, 8, 16, 25, 28, 51, 64, 65.
