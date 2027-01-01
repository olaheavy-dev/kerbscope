# Short, plain words for our source passages (#539)

**Goal.** An answer from the MOT manual or the law begins with short words that anybody understands. The full rule is one tap away, with its official link. The owner approved the words for the five MOT passages on 31 December 2026: "Use all eight (Recommended)", and "Keep it (Recommended)" for the advice to ask a tyre fitter. The words for a subframe came the same day: "Use them (Recommended)". The other passages follow in changes of their own, and a passage without short words works as before.

## How it works

1. **The file.** Under the full text of a passage, `### In short: Name` begins a part in short words. A passage can have several. The most dangerous one is first. A part that can stand alone has a line `Use for: word, word` that names its subject. A part without words is one that nobody has approved yet. A mistake in this form stops the API at its start, and fails a unit test, so it cannot reach a visitor. Then `### More of the rule` begins the part of the full text that search does not read.
2. **The parts.** `ShortPart.For` shows some of the parts only when the question names them and has no other word that we do not know. A person who writes "the tread has a blister" gets every part, the most dangerous first, because the 1.6 mm of tread alone would tell them that the tyre is all right. A question about two parts gets both. With more than one part, each has its own small heading. When a part that applies has no approved words, the answer shows the full text. No AI call. Words such as "missing", "removed" and "cut open" can be about any part of a car, so a part that has them is named only by its own thing together with one of them. "My diesel is missing" is an engine that runs badly, and does not find the rule on the filter. "My dpf is on" is a light, and gets every part.
3. **The AI** reads the same part of the full text as search, and only chooses which passage to show. So a call costs no more than before. It never sees or changes the short words, so what it chooses stays as we measured it.
4. **The answer** has the short words, a closed row "Read the full rule", and the link with the licence by name. A passage without short words shows its full text and its link.
5. **Law.** "General information, not legal advice." stands under each answer that names an Act or its regulations, also the one about a private sale.
6. **Where in the UK.** `where:` at the top of a file is a line that shows under every passage of that file, closed or open. The MOT files say: "These rules are for England, Scotland and Wales. Northern Ireland has different MOT rules." It links to nidirect. Approved on 31 December 2026.
7. **One source list.** The link stands beside its words, so "Where this comes from" does not name it again. When the whole answer is passages, the list is left out: it named a second passage that search found and the answer did not use.

## The full texts

They now carry each fact that the short words have, from the [MOT inspection manual](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles) and the [GOV.UK note on diesel particulate filters](https://www.gov.uk/government/publications/diesel-particulate-filters-guidance-note/diesel-particulate-filters). The largest correction: we said that tampering with emissions equipment makes a car illegal. GOV.UK says that removing the filter almost always does.

## Search

Search does not read the short words, or the end of the full text under `### More of the rule`. The first try with everything in it changed 130 of the 478 different questions in our sets and got 36 of the 49 scored ones right, from 37. A long passage has more everyday words, such as "car" and "its", and these match questions about something else.

Two more changes came from the review:

- **One spelling** (`OneSpelling.cs`). Search and the choice of parts read "sub-frame", "sub frame" and "subframe" as one word. The same goes for seat belt, log book and write-off, for "rust" and "corrosion", and for "sidewall", which only a tyre has.
- **"any" says nothing.** "is this any good?" found the passages with the word "any" in them. Now it finds none.

Together: 38 of the 49 scored questions are right in the first two, from 37 on `main`, and 35 first, from 34. These 23 questions change:

| Questions | Before | Now |
| --- | --- | --- |
| Does the rust matter? / is that rust serious? / what about rust | nothing | 6.1.1, Appendix A (better) |
| Looking at a 2014 hatchback, it failed its MOT three years running on rust ... | 5.2.3 | Appendix A, 6.1.1 (better) |
| Passed its MOT the day before ... the subframe was rotten ... | 1.1.14, 6.1.1 | Appendix A, 6.1.1 (better) |
| The MOT said my brake pipe was corroded ... | 1.1.14, 6.1.1 | 6.1.1, Appendix A (better) |
| brake pipes corroded, "not excessive" ... | 1.1.14, 6.1.1 | Appendix A, 1.1.14 |
| The advert says "full warranty included" but ... tyres and rust ... | 5.2.3 | 5.2.3, 6.1.1 (better) |
| The car was written off by an insurer, is it safe? | reg.29 | write-offs (better) |
| Can you write to the dealer for me? / can you write to him for me / write to them for me | write-offs | nothing (better) |
| Has the manufacturer got any safety work still to do on it? | s.9 | nothing (better) |
| is this any good? / any good? | Appendix A and one more | nothing (better) |
| Is this car any good? | tax, reg.29 | 1.1.14, tax (none fits) |
| My friend wants to collect this Astra under its own steam ... | s.9, s.100 | complaints (none fits) |
| this is the car, any sign of it at the last MOT? | 5.2.3, Appendix A | 1.1.14 (none fits) |
| Before I hand over any money ... the brakes were ... | quotes, 5.2.3 | quotes, s.100 (none fits) |
| Which part of this bill was not on the MOT sheet? | 6.1.1, Appendix A | 6.1.1, 5.2.3 (none fits) |
| warning lamp comes on for abs then goes off ... | 5.2.3, reg.29 | reg.29 (none fits) |
| what about this one, any faults? | nothing | s.19 (a car's history answer never shows it) |
| Is any rubber close to needing replacement? | 5.2.3 | nothing (worse: it matched on "any") |

## Where else passages go

| Place | What it does now |
| --- | --- |
| A saved conversation | Keeps the short words that the person saw, with the source and the licence by name. Not the full rule. |
| Letters | Unchanged. They list the title and the link of a law, and no text of it. |
| `search_uk_knowledge` (MCP) | Gives `shortWords` beside the full `content`, with each address in brackets and no Markdown. |
| The recordings of the AI calls | The new full texts are in the requests, and the new words in the answers. |

## Tests

- Unit: `ShortPartTests` (the form; the choice, with a generated test of each word with each mistake of one letter, of pairs and of unknown damage; that no figure or grade is only in the short words; and a mark for each approved text, so nobody changes one by accident), `AnswerFactsTests`, `FactAnswerHarnessTests`, `McpToolsTests`.
- Page: `GuideText.test.tsx`, `lead.test.ts`; pictures in `e2e/lively-cards.spec.ts`, closed and open, for phone and laptop, light and dark.
- Journey: `journeys/source-words.spec.ts` asks the real API about tyre tread, a bulge, a removed filter, a rusty sub-frame, a blister (which gets every part), a zone and a private sale. It needs no sample car. The journeys run with no AI, so the test adds the topic that the AI would choose. With no AI, an answer about a car shows only its records, so `FactAnswerHarnessTests` and the pictures cover a passage in that answer.

## Part 2: zones, write-offs, tax, garage quotes and complaints

The owner approved these words on 31 December 2026 ("Use them all (Recommended)", and "Words and amounts (Recommended)" for tax). The five passages have ten parts. The part about central London has only its own sentence.

- **All the parts always show.** One part may stand alone only when it leaves out no cost, danger or limit that another part adds to its subject. The defects of the MOT are apart from each other, so they choose. In every other passage one part changes the other, for example the standard of a zone and its charge, so these have no `Use for:` line. `OnlyADefectOfTheMotStandsAlone` tests it.

- **An amount with a last day.** `Until 2027-03-31:` holds the sentence with the tax amounts. From 1 April 2027, UK time, the code leaves it out, and the other words stay. When both parts about tax show, it shows once. **Each March**, read the [new rates](https://www.gov.uk/vehicle-tax-rate-tables) and change `uk-rules/vehicle-tax-ved.md`. The file says so at its top, and `SearchUkKnowledge_StopsTheTaxAmountsAfterTheirLastDay` tests the change of day.
- **Next pages.** `Link:` gives the three checkers of the zones, and the Financial Ombudsman Service. The page about finance commission is a link in its sentence.
- **Free advice.** `Free advice:` shows the consumer service of every nation from `contacts.ts`, because we do not know where the person lives and never guess.
- **Official pages.** The two playbooks are now two files, so each has its own official link in place of a file of ours. Their number and our own licence name do not show, because they mean nothing to a visitor.
- **One legal claim corrected.** The reasonable price comes from section 51 of the Consumer Rights Act 2015, and not from the Service and Repair Code.

- **More spellings.** `OneSpelling.cs` now also reads "ULEZ", "LEZ", "CAZ" and the full names of the zones as one name, "euro6" as "euro 6", "cat-n" as "category n", "road-tax", "ombudsmen", and "complain" as "complaint". `EachWayToWriteANameFindsThePassage` makes the questions.
- **Two texts for search.** The sentence about the Congestion Charge is now in the part that search reads, and a question about a "dealership", "dealers" or a "total loss" reads as "dealer" and "write-off", so a question with these words finds its passage.

Search, against part 1: 39 of 49 in the first two, from 38, and 36 first, from 35. A list of 5,386 short questions, made from the words of the passages, that find something on `main` was run too, and a reviewer ran one of 5,481. The reviewer counted 23 that found nothing: 19 by chance or harmless, such as "cat never", 3 about a total loss, which are corrected, and "dealership 2016 car". These of the 478 questions change:

| Question | Before | Now |
| --- | --- | --- |
| ok back to the first one, does it meet ulez? | s.24 | zones, s.24 (better) |
| Will I be stung by ULEZ in this one? | nothing | zones (better) |
| Does it meet euro 6 | nothing | zones (better) |
| Is this electric car exempt from the ULEZ charge? | tax, zones | zones, tax (better) |
| back to the cat s thing, does that show on the MOT | 5.2.3, 1.1.14 | write-offs, 5.2.3 (better) |
| The dealer ignores my complaint, who do I go to next? | nothing | complaints (better) |
| Help me complain to the garage | nothing | complaints (better) |
| Write a complaint to the dealer | nothing | complaints (better) |
| who do i complain to about a car dealer that wont answer ... | reg.29, s.22 | reg.29, complaints (better) |
| escalate dispute Motor Ombudsman Financial Ombudsman | complaints, quotes | complaints (better) |
| Can you write to the dealer listing the advisories ... | nothing | complaints (it fits a letter to a dealer) |
| Create a letter to explain the fault to the dealer ... | nothing | complaints (as above) |
| write me a letter to the dealer rejecting the car | s.22 | s.22, complaints (as above) |
| Does the dealer have to pay for the repair? | nothing | complaints (section 23 fits better, see part 3) |
| Send the dealer a letter about my car ... which broke down after a week | reg.29, s.22 | reg.29, complaints (worse; part 3 puts section 22 first) |
| Do I have to let the dealer try a repair first? | s.22, s.24 | s.24, s.22 (both show; part 3 puts section 22 first) |
| Passed its MOT the day before I collected it, then ... the subframe was rotten ... | Appendix A, 6.1.1 | Appendix A, complaints (worse; part 3 finds section 22) |
| Add up this repair estimate for me, tax included. | quotes, complaints | complaints, quotes (a quote answer never shows the note on complaints) |
| Which lines of this repair quote could I ask the garage to leave off? | quotes, complaints | complaints, quotes (as above) |
| Before I hand over any money, can you see from its past tests ... | quotes, s.100 | quotes, complaints (none fits) |
| found out after buying that the mileage was wound back by 40k ... | reg.29, 5.2.3 | 5.2.3, reg.29 (neither fits) |
| the dealer didn't say it was cat s | write-offs | write-offs, complaints (the first is the same) |
| What will I actually pay the garage once UK VAT is added ... | quotes, write-offs | quotes, tax (the first is the same) |
| Do they need to replace all four injectors ... | s.100, write-offs | s.100 (the first is the same) |
| The seller swears it has only ever done low miles ... | zones, write-offs | zones (the first is the same) |
| They charged me for parts I did not ask for | Appendix A, write-offs | Appendix A (the first is the same) |

## Part 3: the law and the finance rules, with #626

The owner approved the main words of the ten passages, the line under the Consumer Rights Act, and the line on faults under sections 99 and 100, on 31 December 2026 ("Use them (Recommended)", "Yes, add it (Recommended)", "Use them all (Recommended)" and "Use both (Recommended)"). Optional sentences of the draft are not in.

- **Only for (#626).** The right to cancel a car bought online, and what a person owes who ends the finance, came first for most questions about a fault. `Only for: word, word` under the heading of a passage leaves it out unless the question has one of the words, or names the section or its Act. Regulation 29 and sections 99 and 100 have it.
- **The full texts** have the corrections that the check against legislation.gov.uk marked as real. Two points wait for a solicitor, so no text states a rule on them: cancelling a car that is on finance, and section 75 with hire purchase.
- **Where they show.** A typed question about rights opens the card with four questions, a private sale gets a fixed text, and the other specialists leave out law for a buyer, because they do not know the seller. So today a chat answer shows none of these words, and none of the words on complaints: only `search_uk_knowledge` gives them. No journey can reach them, so pictures and unit tests cover them. Whether the card should show the rule too is a choice for the owner.
- **Letters.** The finance letter goes to the finance company and says to send the dealer a copy, as the approved line does.

- **A way to buy, not a word.** "I phoned the dealer to reject the car" does not say that the car was bought by phone. So a phone, an app or a website opens regulation 29 only beside a word about buying. "Delivery", "14 days" and "no fault" (`Second for:`) let it come second, after another rule of law. When the person did buy at a distance, or had the car delivered at home, it is always one of the two that show, because its 14 days end first. For a fault, section 22 comes before it, or section 19 when the question counts months. `EachWayToBuyAtADistanceFindsThe14Days`, `AFaultInACarBoughtAtADistanceFindsThe30DaysAndThenThe14`, `ACarWithNoFaultCanStillHaveThe14Days` and `AWordOfTheOnlineNoteDoesNotHideTheRulesOnFaults` test each word beside each other one.
- **Section 24 has no "(see "the first 30 days")".** The approved draft has these words in brackets. The answer has no part or link with that name, so they point to nothing, and the sentence says the same without them.
- **Contract hire (PCH)** is no hire purchase, so it does not open sections 99 and 100.
- **"Not" and spellings.** "My car is not on finance" and "I did not buy it online" do not open those rules. `OneSpelling.cs` also reads "on-line", "telephone", "canceled", "hire-purchase", "credit-card" and "6-month" as one spelling each.

Search, against part 2: 44 of 49 in the first two, from 39, and 42 first, from 36. 64 of the 478 questions change. Every question about a fault that had regulation 29 or section 99 or 100 first now has the Consumer Rights Act there, or a rule on the MOT. These are not better:

| Question | Before | Now |
| --- | --- | --- |
| dealer says i have to use the warranty first, is that true? | s.24, tax | tax (worse) |
| write a chaser, sent the first one two weeks ago ... | s.24, tax | tax (neither fits) |
| bought the car a month ago and now its at the garage for a new turbo ... | reg.29, s.19 | s.24, s.19 (section 22 fits better) |
| advert said it had heated seats ... where do i stand | nothing | s.24 (section 9 fits better) |
| is 30 days counted from when i paid or when i picked it up | s.100 | s.75 (section 22 fits) |
| Has the odometer been wound back? | nothing | s.22 (the records answer this, not a rule) |
| how do i get my money back from the bank after a scam text | nothing | s.22 (does not fit) |
| does that cover all of it | nothing | s.9 (no subject) |
| Anything on the suspension that keeps coming up year after year? | 5.2.3, tax | tax, 5.2.3 (none fits) |
| My dad bought a car and the dealer keeps fobbing him off ... | reg.29 | nothing |

Not found yet: "who has to prove the fault", "deduction for miles I drove", "debit card", "chargeback", "VT my car", and a fault with no word such as "faulty" or "refund", for example "gearbox gone after 5 months".
