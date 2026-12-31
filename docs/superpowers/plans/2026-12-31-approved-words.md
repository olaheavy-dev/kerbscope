# Five approved words and lines (#483, #524, #540, #544, #545)

The owner approved the words on 31 December 2026.

## #483: two sentences in our notes on the Consumer Rights Act 2015

The owner: "Use the corrected words (Recommended)", for both.

- **Section 22.** Was: "within 30 days of delivery or transfer of ownership". Now a right to reject for a full refund within 30 days, and then: "The 30 days start on the day after both of these have happened: the car has been delivered, and the buyer owns it (on hire purchase, has possession of it)." ([section 22(3)](https://www.legislation.gov.uk/ukpga/2015/15/section/22))
- **Section 19(14) and (15).** Was: "Where a fault appears after 30 days and within six months of delivery". Now: "A fault that appears within six months, counted from the day of delivery, is treated as present at delivery, unless it is shown that it was not or this does not fit the kind of fault. This helps with a repair, a replacement, a price reduction or the final right to reject. It does not apply to the 30-day right to reject." The passage names the section first, as before. ([section 19](https://www.legislation.gov.uk/ukpga/2015/15/section/19))
- **Tests:** `RagPipelineTests.cs` ties each passage to these words, and to the days that the rights check counts. `make evals` must score as before: 32 of 42 passages found.
- **One label of the evals changes.** For quote-15 in `facts-second.json`, search no longer brings a brake passage that did not belong, so the label for it goes. The paid run of 28 December used the older file (its commit is in `docs/evals/2026-12-28-haiku-facts.md`).
- **Known cost, not scored by the evals:** search compares words, so two questions lose the passage of section 23 from their first two results: "Is the dealer liable for a fault after five months?" and "What are my rights if a used car develops a fault after two months?" (the second had section 22, and only a third result had section 23). The old text had the word "after".

## #524: the engine number on the viewing checklist

The owner: "Add it to the VIN line (Recommended)".

- The line: "The VIN and the engine number match the logbook."
- Below it: "The VIN is the car's own number, stamped on its body. The engine number is the engine's own number."
- GOV.UK says: "Check the vehicle identification number and engine number. Make sure these match the details on the log book." ([checks when buying a used car](https://www.gov.uk/checks-when-buying-a-used-car)) It says that a VIN is ["stamped into the chassis"](https://www.gov.uk/vehicle-registration/vehicle-identification-number).
- A tick that a browser kept for the old line does not count for the new one, because the person checked only the VIN.
- **Tests:** `viewing.test.ts` and `page.test.tsx`.

## #540: the name in the credits

The owner: "Home and privacy pages (Recommended)".

- True today: `pricing-hero.webp` is on the home page, and `privacy-hero.webp` is on the Privacy page.
- `signin-hero.webp` is on the sign-in page, which nobody sees while sign-in is switched off. The name needs that page too when it is switched on.
- **Test:** `credits.test.ts` follows the imports from each page to its picture, so it fails when a picture moves.

## #544: the finance card names a button that it does not have

- The card says: Choose "Change the figures", then press "Check these figures". The window has the second button, so its words stay.
- **Tests:** `cardNotes.test.tsx` presses each button that the finance and quote cards name, and checks that an old answer offers nothing to copy or send. Pictures: `finance.spec.ts`, "changed".

## #545: a limit in the rights window

- A limit shows in the API's words, in the same line as the other windows, and on the card. Any other refusal keeps its words.
- **Tests:** a limit for a short time and a limit for the day in `RightsTool.test.tsx`, `ToolCards.test.tsx` and `limits.spec.ts`, with pictures. No journey can reach it: the API sets no limit on the rights check today.
