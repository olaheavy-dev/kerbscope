# Rights letter plan (issue #148)

**Goal:** after the rights check, a buyer gets a letter that already holds their answers and the car's record.

## What changes

- **A letter section on `/rights`**, for a car from a dealer only. It asks for the fault, the number plate and two names. In the first 30 days it also asks what the person wants. After six months it asks what shows that the fault was there.
- **The car's name and its last MOT date before the sale** come from the records. The MOT's advisories are not used as the fault, because an advisory does not prove one.
- **On HP and PCP** the letter is to the finance company (section 7), and it names the dealer and the agreement number. The page says to send a copy to the dealer.
- **A refund letter** shows the last day for the dealer to get it (section 22). A repair letter warns people whose repair already failed, because it does not ask for a price cut or a final return (section 24).
- **One shared box to read, confirm and copy** (`DraftToCopy`), now also used by the garage message.
- The page writes the letter in the browser. The names and the fault are not sent to Kerbscope. Only the number plate is, to read the car's record.

## Cases and tests

All are in `letter.test.tsx` unless named.

| Case                                                                                            | Test                                                                                                                 |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| The whole letter, with the MOT date before the sale and not after it                            | "fills in the car, the fault, the dates"                                                                             |
| Missing details                                                                                 | "asks for every missing detail and makes none up"                                                                    |
| Each time limit asks for the right thing                                                        | "asks for a repair in the first six months", "asks for proof after six months"                                       |
| HP and PCP                                                                                      | "ends a finance agreement", "does not say that a finance customer bought the car"                                    |
| Any change removes the confirmation, also one that is typed back                                | "copies only words that were confirmed"                                                                              |
| A plate that cannot be real                                                                     | "explains a number plate that cannot be real"                                                                        |
| A plate that is not found (the demo knows only its sample cars), or records that cannot be read | "still writes the letter without the records"                                                                        |
| A date changes after the person wrote their own words                                           | "keeps the person's words when a date changes"                                                                       |
| A date or an answer changes, or the person leaves or types, while the car's record loads        | "writes no letter from old dates", "can write a letter after the person leaves", "keeps words that the person types" |
| An answer changes after the letter was written                                                  | "says when an answer changed"                                                                                        |
| 360 and 1440 px, focus and contrast                                                             | "the letter fits and is accessible" in `e2e/rights.spec.ts`                                                          |
| Whole journey with YP17 KRI                                                                     | "your rights: the letter holds the car's own record" in `journeys/features.spec.ts`                                  |

## Docs checked

- Consumer Rights Act 2015, sections [7](https://www.legislation.gov.uk/ukpga/2015/15/section/7), [9](https://www.legislation.gov.uk/ukpga/2015/15/section/9), [19](https://www.legislation.gov.uk/ukpga/2015/15/section/19), [20](https://www.legislation.gov.uk/ukpga/2015/15/section/20), [22](https://www.legislation.gov.uk/ukpga/2015/15/section/22) and [23](https://www.legislation.gov.uk/ukpga/2015/15/section/23)
- [Clipboard writeText](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText), MDN

## Checks

`make check`, a fresh review, then `@codex review`.
