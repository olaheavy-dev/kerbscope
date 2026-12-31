# "About your earlier question" (#590)

A person asks "reader says P0420", and then "is that dangerous?". Kerbscope has no checked answer to the second question. Until now the reply was our guide about brake discs with the fault code beside it, because that guide has the word "dangerous". The guide was wrong, and it was the big answer.

The owner chose from pictures on 31 December 2026: "D: Earlier fact first (Recommended)".

## What the person sees

| The new question | The reply |
| --- | --- |
| Has no answer of its own, and no car is open | The earlier fact comes first and is open, with the label "About your earlier question" and the person's own words |
| Has a good answer of its own, or a car is open | That answer, as it is with no link. The earlier fact is a closed row under it |

- A fault code never answers "is that dangerous?", so the line "Kerbscope could not find a checked answer to this question." stands under it. A guide can hold the answer, so it does not get that line.
- When the AI links the wrong question, the person sees at the top which question the reply is about.

## Rules

`KerbscopeAgentHarness` decides all of this in one place. The AI still only returns the number of an earlier question, there is no extra AI call, and [decision 0006](../../decisions/0006-warnings-first-answers.md) holds.

1. The new question is always answered alone first. A link never adds a fact to that answer. It can only add the earlier fact in a part of its own, and leave out a guide.
2. **When every word of the new question is an everyday one, the guides that it matched are left out** of the text, the sources and the steps, but only when there is an earlier fact to show. Everyday words are those of `QuestionSubject`, and "fail" and "MOT". So "would it fail on that?" and "would that get an MOT" do not keep the brake guide. "Brake pipes corroded, is that serious" has words of its own, so it keeps its guides under any link.
3. The new question has to name nothing ("why?") or point back ("it", "that", "this", "one"). "What about tyre tread?" does neither, so a wrong link shows nothing.
4. The earlier fact is looked up again from the earlier question alone: its first fault code, or else the first guide that it finds.
5. There is no block for: an earlier question about another car, a question that the car's records answer ("is it taxed?", "how old is it?"), a safety recall, a letter, a form, a private sale, a fact that the answer already shows, an unknown fault code, or an earlier question that names nothing. An earlier question that finds law about buyer rights gives no block, because its seller is not known.
6. The limit of five lookups for each question stays. The new question comes first, and the block is left out when there is no room. A lookup for the block that finds nothing is one more step in "How Kerbscope worked this out", and changes nothing else.
7. "Is that the turbo" finds nothing alone, so it still counts as being about the fault code. "Will it wreck the engine" after it then gets the code too.
8. A question that names nothing and has no earlier question is #620, and does not change here.

## The person's words

The server sends back the number of the earlier question and never its words. The page has them, and shows them as text, cut between two words at about 60 letters. A saved answer has the label and the fact, and not the words.

## Tests

| What | Where |
| --- | --- |
| The 11 messages of our 59 that need the link, one by one | `EarlierFactTests` |
| No question loses a guide that its label needs | `EarlierFactTests`, each labelled question with four unlike links |
| Every question of our sets, linked to every unlike one: only the named ones change, and only as above | `WrongLinkTests` |
| Private sale, buyer rights law, another car, recalls, records, no room for a lookup | `EarlierFactTests` |
| The whole server, and what a save keeps | `ChatMemoryApiTests` |
| The page, the 60 letters, words as text | `EarlierQuestion.test.tsx` |
| Pictures on a phone and a laptop, light and dark, and the usual checks for access | `e2e/earlier-question.spec.ts` |
| P0420 and then "is that dangerous?", with the real server | `journeys/earlier-question.spec.ts`. Only the AI is a stand-in, and it only chooses ids |

## The paid run

Prepared, and **not** run. It needs the owner's approval of the price first. `make evals-conversations-paid` is the test of [whole conversations](2026-12-31-whole-conversations.md), with the same limit. It now also counts the wrong links that reach an answer, and says for each one if the wrong fact came first or stood in a closed row. A wrong fact that comes first counts as a failed answer. One in a closed row does not, because the right answer is above it.

With an AI that always chooses right, which costs nothing, our own code now shows 41 of the 42 facts that a follow-up needs. It was 32. The one that is missing is in "back to the cat s thing, does that show on the MOT". It names its own subject, so its label needs no link, and our search finds no guide about write-offs for those words.
