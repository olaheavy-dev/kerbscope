# Short, plain words for our source passages (#539)

**Goal.** An answer from the MOT manual or the law begins with short words that anybody understands. The full rule is one tap away, with its official link. The owner approved the words for the five MOT passages on 31 December 2026: "Use all eight (Recommended)", and "Keep it (Recommended)" for the advice to ask a tyre fitter. The other passages follow in changes of their own, and a passage without short words works as before.

## How it works

1. **The file.** Under the full text of a passage, `### In short: Name` begins a part in short words. A passage can have several. With more than one part, each has a line `Use for: word, word` that names its subject, and the most dangerous one is first. A part without words is one that nobody has approved yet. A mistake in this form stops the API at its start, and fails a unit test, so it cannot reach a visitor. Then `### More of the rule` begins the part of the full text that search does not read.
2. **The parts.** `ShortPart.For` shows some of the parts only when the question names them and has no other word that we do not know. A person who writes "the tread has a blister" gets every part, the most dangerous first, because the 1.6 mm of tread alone would tell them that the tyre is all right. A question about two parts gets both. With more than one part, each has its own small heading. When a part that applies has no approved words (the subframe), the answer shows the full text. No AI call.
3. **The AI** reads the same part of the full text as search, and only chooses which passage to show. So a call costs no more than before. It never sees or changes the short words, so what it chooses stays as we measured it.
4. **The answer** has the short words, a closed row "Read the full rule", and the link with the licence by name. A passage without short words shows its full text and its link.
5. **Law.** "General information, not legal advice." stands under each answer that names an Act or its regulations, also the one about a private sale.
6. **Where in the UK.** `where:` at the top of a file is a line that shows under every passage of that file, closed or open. The MOT files say: "These rules are for England, Scotland and Wales. Northern Ireland has different MOT rules." It links to nidirect. Approved on 31 December 2026.
7. **One source list.** The link stands beside its words, so "Where this comes from" does not name it again. When the whole answer is passages, the list is left out: it named a second passage that search found and the answer did not use.

## The full texts

They now carry each fact that the short words have, from the [MOT inspection manual](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles) and the [GOV.UK note on diesel particulate filters](https://www.gov.uk/government/publications/diesel-particulate-filters-guidance-note/diesel-particulate-filters). The largest correction: we said that tampering with emissions equipment makes a car illegal. GOV.UK says that removing the filter almost always does.

## Search

Search does not read the short words, or the end of the full text under `### More of the rule`. The first two results of all 478 different questions in our sets, against `main`:

| What search reads | Questions that change | Right in the scored set (49) |
| --- | --- | --- |
| Everything, with the short words | 130 | 36 |
| The full text with the new sentences | 78 | 34 |
| **The first part of the full text (chosen)** | 4 | 37, as before |

A long passage has more everyday words, such as "car", "drive" and "its", and these match questions about something else. The four changes:

| Question | Before | Now |
| --- | --- | --- |
| Passed its MOT the day before I collected it, then a mechanic found the subframe was rotten a week later. Does the dealer have to take it back? | 1.1.14, 6.1.1 | 6.1.1, 1.1.14 (better) |
| The MOT said my brake pipe was corroded. Is this quote for that? | 1.1.14, 6.1.1 | 6.1.1, 1.1.14 (better) |
| Which part of this bill was not on the MOT sheet? | 6.1.1, Appendix A | 6.1.1, 5.2.3 (none fits) |
| is this any good? | Appendix A, 5.2.3 | Appendix A, s.9 (none fits) |

## Where else passages go

| Place | What it does now |
| --- | --- |
| A saved conversation | Keeps the short words that the person saw, with the source and the licence by name. Not the full rule. |
| Letters | Unchanged. They list the title and the link of a law, and no text of it. |
| `search_uk_knowledge` (MCP) | Gives `shortWords` beside the full `content`. |
| The recordings of the AI calls | The new full texts are in the requests, and the new words in the answers. |

## Tests

- Unit: `ShortPartTests` (the form; the choice, with a generated test of each word with each mistake of one letter, of pairs and of unknown damage; that no figure or grade is only in the short words; and a mark for each approved text, so nobody changes one by accident), `AnswerFactsTests`, `FactAnswerHarnessTests`, `McpToolsTests`.
- Page: `GuideText.test.tsx`, `lead.test.ts`; pictures in `e2e/lively-cards.spec.ts`, closed and open, for phone and laptop, light and dark.
- Journey: `journeys/source-words.spec.ts` asks the real API about tyre tread, a bulge, a removed filter, a blister (which gets every part) and a private sale. It needs no sample car. The journeys run with no AI, so the test adds the topic that the AI would choose. With no AI, an answer about a car shows only its records, so `FactAnswerHarnessTests` and the pictures cover a passage in that answer.
