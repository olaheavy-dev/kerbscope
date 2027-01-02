# Five approved words and lines (#483, #524, #540, #544, #545)

The owner approved the words on 31 December 2026.

## #483: two sentences in our notes on the Consumer Rights Act 2015

The owner: "Use the corrected words (Recommended)", for both.

- **Section 22.** Was: "within 30 days of delivery or transfer of ownership". Now a right to reject for a full refund within 30 days, and then: "The 30 days start on the day after both of these have happened: the car has been delivered, and the buyer owns it (on hire purchase, has possession of it)." ([section 22(3)](https://www.legislation.gov.uk/ukpga/2015/15/section/22))
- **Section 19(14) and (15).** Was: "Where a fault appears after 30 days and within six months of delivery". Now: "A fault that appears within six months, counted from the day of delivery, is treated as present at delivery, unless it is shown that it was not or this does not fit the kind of fault. This helps with a repair, a replacement, a price reduction or the final right to reject. It does not apply to the 30-day right to reject." It has a passage of its own ("CRA 2015 s.19"), whose heading names the section, so there are now 20 passages. Section 23 keeps only its own sentence, and its title no longer names the six months. ([section 19](https://www.legislation.gov.uk/ukpga/2015/15/section/19))
- **Tests:** `RagPipelineTests.cs` ties each passage to these words, and to the days that the rights check counts. `make evals` finds 33 of the first 42 passages (32 before, and search-25 is new), and 37 of 49 with the seven new questions.
- **One label of the evals changes.** For quote-15 in `facts-second.json`, search no longer brings a brake passage that did not belong, so the label for it goes. The paid run of 28 December used the older file (its commit is in `docs/evals/2026-12-28-haiku-facts.md`).
- **Why section 19 has its own passage.** Search compares words. In one passage with section 23, the longer words hid both sections from ordinary questions. The first two results, before (`main`), with one passage, and with two:

  | Question | `main` | One passage | Two passages |
  | --- | --- | --- | --- |
  | Is the dealer liable for a fault after five months? | s.23, s.22 | s.22, reg.29 | s.19, s.22 |
  | What are my rights if a used car develops a fault after two months? | reg.29, s.22 | reg.29, VED | reg.29, s.19 |
  | The gearbox failed four months after I bought the car from a dealer. Who pays? | reg.29, s.22 | reg.29, s.22 | reg.29, s.22 |
  | My car developed an electrical fault after three months. What can I ask the dealer for? | reg.29, s.23 | reg.29, s.22 | reg.29, s.19 |
  | It is five months since I bought the car and the clutch has gone. Is it the dealer's problem? | MOT 1.1.14, VED | MOT 1.1.14, VED | MOT 1.1.14, VED |
  | A fault appeared six weeks after I bought my car. Can I make the dealer fix it? | reg.29, s.23 | reg.29, s.22 | s.19, reg.29 |
  | The dealer says a fault after two months is just wear and tear. Is that right? | s.22, s.23 | s.22, s.23 | s.19, s.22 |
  | The engine broke within six months. Does the dealer have to repair it? | s.23, s.22 | s.23, s.22 | s.19, s.22 |

  The first two are in a unit test. The other six, written before their results were seen, are in the scored set. The two that still fail are on its list of known mistakes.
- **A question that names a section finds it first.** The new passage took a place in the results, so "What does section 23 of the Consumer Rights Act say?" had section 23 third, and the chat shows two. `HybridRrfRanker` now puts a named section first: "section 23", "s.23", "s 23" and "CRA 23", and "s23" where the question names an Act. A number straight after an Act is a section only when the question ends there, or goes on with a word that a number cannot count, such as "say". So "24 days" and "24 pounds" are no sections, and "CRA 22 and 24" names two. "s23" alone still finds nothing. The Act itself is compared since [#597](https://github.com/olaheavy-dev/kerbscope/issues/597): "section 9 of the Consumer Credit Act" no longer puts section 9 of the Consumer Rights Act first.
- **What the new passage costs.** Two questions that name no section have other results. "It's been eight months since I bought it. Can I still ask the dealer to repair the engine?" had sections 23 and 24, and now has 19 and 22, because its words match the passage about faults and time. The six-month rule does not help after eight months, so this is a loss. It is search-49 on the list of known mistakes. In return, six of the eight questions above now find the six-month rule, where `main` found it for five. "How does CRA 2015 protect me?" has sections 19, 9 and 23 first, and no longer section 22, so its unit test now expects section 9.
- **On the card,** the first sentence of section 23 is now too long to be large, so all of its text has the usual size.

## #524: the engine number on the viewing checklist

The owner: "Add it to the VIN line (Recommended)".

- The line: "The VIN and the engine number match the logbook."
- Below it: "The VIN is the car's own number, stamped on its body. The engine number is stamped on the engine."
- GOV.UK says: "Check the vehicle identification number and engine number. Make sure these match the details on the log book." ([checks when buying a used car](https://www.gov.uk/checks-when-buying-a-used-car))
- **Where the VIN is:** GOV.UK says that it is ["usually stamped into the chassis"](https://www.gov.uk/vehicle-registration/vehicle-identification-number). DVLA's [INF318](https://www.gov.uk/government/publications/making-changes-to-a-vehicle-and-registering-kit-built-kit-converted-and-reconstructed-classic-vehicles-inf318/making-changes-to-a-vehicle-and-registering-kit-built-kit-converted-and-reconstructed-classic-vehicles-inf318) names the "chassis, monocoque bodyshell or frame" as the part that carries the stamp.
- **Where the engine number is:** Kia's manual says "The engine number is stamped on the engine block" ([Kia, engine number](https://ownersmanual.kia.com/full_webhelp/MQ4/2023/en_RG/topics/chapter8_13.html)). GOV.UK does not say where it is.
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

- A limit for a short time shows in the API's words, in the same line as the other windows, and on the card. Any other refusal keeps its words.
- **No line for a limit of the day.** The API's lines for the day name car checks or ratings, which would be untrue here, and the website has no line that is true for any check. No such limit exists on the rights check today. If one comes, it needs its own approved words. Until then the window says "We could not check your dates just now."
- **Tests:** a limit for a short time in `RightsTool.test.tsx`, `ToolCards.test.tsx` and `limits.spec.ts`, with pictures. No journey can reach it: the API sets no limit on the rights check today.
