# Short, plain words for our source passages (#539)

**Goal.** An answer from the MOT manual or the law begins with short words that anybody understands. The full rule is one tap away, with its official link. The owner approved the words for the five MOT passages on 31 December 2026: "Use all eight (Recommended)", and "Keep it (Recommended)" for the advice to ask a tyre fitter. The words for a subframe came the same day: "Use them (Recommended)". The other passages follow in changes of their own, and a passage without short words works as before.

## How it works

1. **The file.** Under the full text of a passage, `### In short: Name` begins a part in short words. A passage can have several. With more than one part, each has a line `Use for: word, word` that names its subject, and the most dangerous one is first. A part without words is one that nobody has approved yet. A mistake in this form stops the API at its start, and fails a unit test, so it cannot reach a visitor. Then `### More of the rule` begins the part of the full text that search does not read.
2. **The parts.** `ShortPart.For` shows some of the parts only when the question names them and has no other word that we do not know. A person who writes "the tread has a blister" gets every part, the most dangerous first, because the 1.6 mm of tread alone would tell them that the tyre is all right. A question about two parts gets both. With more than one part, each has its own small heading. When a part that applies has no approved words, the answer shows the full text. No AI call. Words such as "missing", "removed" and "cut open" can be about any part of a car, so they name a part only beside its own thing: "my diesel is missing" is an engine that runs badly, and does not find the rule on the filter.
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
- Journey: `journeys/source-words.spec.ts` asks the real API about tyre tread, a bulge, a removed filter, a rusty sub-frame, a blister (which gets every part) and a private sale. It needs no sample car. The journeys run with no AI, so the test adds the topic that the AI would choose. With no AI, an answer about a car shows only its records, so `FactAnswerHarnessTests` and the pictures cover a passage in that answer.
