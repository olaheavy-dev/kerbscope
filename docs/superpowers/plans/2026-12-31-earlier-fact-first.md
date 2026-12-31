# "About your earlier question" (#590)

A person asks "reader says P0420", and then "is that dangerous?". Kerbscope has no checked answer to the second question. Until now the reply was our guide about brake discs with the fault code beside it, because that guide has the word "dangerous". The guide was wrong, and it was the big answer.

The owner chose from pictures on 31 December 2026: "D: Earlier fact first (Recommended)".

## What the person sees

| The new question | The reply |
| --- | --- |
| Names nothing: "is that dangerous?", "can I still drive it?", "what does that mean?" | The earlier fact comes first and is open, with the label "About your earlier question" and the person's own words. With a car open, the warnings in its records stay under it, and its other records do not show |
| Has a subject of its own, and an answer | That answer, as it is with no link. If it points back ("would it fail on that?"), the earlier fact is a closed row under it |
| Anything else | The same reply as with no link |

- A fault code never answers "is that dangerous?", so a line under it says that Kerbscope found no checked answer. A rule of the MOT manual can hold the answer to that, so it gets the line only when the question is about a cost or a meaning.
- That line says "your new question", because "this question" was not clear under a block about the earlier one. The owner approved it on 31 December 2026: "Kerbscope could not find a checked answer to your new question." ("Use it (Recommended)").
- Under a rule stand its source, "MOT 5.2.3, on GOV.UK", and its licence, "Open Government Licence v3.0". The owner approved both the same day: "Use both (Recommended)".

## Rules

The AI can link the wrong question. A missing block costs little, and a wrong one can hurt. The first version left out what a list named and showed all the rest, and a review with wrong links found that it could hide the right safety guide. So the default is now to show nothing. `KerbscopeAgentHarness` decides all of this in one place, there is no extra AI call, and [decision 0006](../../decisions/0006-warnings-first-answers.md) holds.

1. **The earlier fact comes first only when all of these hold.** Otherwise the new question is answered alone, with none of its guides left out.
   - Every word of the new question is in the small lists of `QuestionSubject.OnlyAsksAboutThat`: words that point back, small words, and words that ask about danger, driving on, meaning or cost. One other word, such as a part, "MOT", "fail", "money" or "stolen", and the question is answered alone.
   - One of its words points back ("that", "it"), unless the question is one word. "How do I drive safely?" and "what does dangerous mean?" point at nothing.
   - Each question between the earlier one and this one has only words of those lists too. After "my pedal goes to the floor", "is that dangerous?" is about the pedal, whatever the AI linked. The server sees only what the page sends, so the page sends only the questions after the last turn that it cannot send. Such a turn is a reply that asks which car it is, a hello, a finance question, a card, another car, a closed tour, or a check that failed.
   - The earlier fact is a fault code, or one of four rules of the MOT manual: 5.2.3 (tyres), 1.1.14 (brake discs), 6.1.1 (structure) and 8.2.2 (diesel smoke). Never law, finance, tax, a playbook or a note about write-offs or clean air.
   - For a rule, the earlier question names the thing ("tyre") and one of the named parts of [#539](2026-12-31-plain-source-words.md) ("lump"), and has no word that we do not know and no denial ("there is no lump"). Where our search puts a guide says nothing: "airbag light" found brake discs.
2. **The closed row** needs the last three points, an answer of its own, and "that", "those" or "them". "It" and "this" can be the car. The row never changes the answer.
3. A fault code counts only when every other word of its question is about the reader or the light ("engine light is on, reader says"). "P0420 and my brake pedal goes to the floor" and "it was not P0420" give nothing, because "that" can be the other thing.
4. A chain goes on only from a fact that came first. After any other answer, the next question starts again.
5. Only the MOT and history specialist does this. A safety recall, a letter, a form and buyer rights law get nothing from it.
6. The limit of five lookups for each question stays, and the block is left out when there is no room.
7. When the earlier fact comes first, there is nothing to choose, so the second AI call is not made.
8. A question that names nothing and has no earlier question is #620, and does not change here.

## What this gives up

Of the 11 messages of our 59 that need the link, two get the fact first, two get it in a closed row, and seven get nothing: "could I drive it home 60 miles like that", "is that the turbo" after "sorry I read it wrong, its P0299", "mine have a lip on the edge, is that the same thing", "will it wreck the engine if I leave it", "so would I pay anything to drive it there" after a clean air zone, and "is it safe" and "would you buy one" after "cat s".

## The person's words

The server sends back the number of the earlier question and never its words. The page has them, and shows them as text, cut between two words at about 60 letters and never through an emoji. When the code or the part comes after the cut, the words around it show. A saved answer has the label, the fact and, when the chat showed it, "Kerbscope could not find a checked answer to your new question.", each on a line of its own. A closed row is saved too, under the answer and after the same label. The save has none of the person's words from the earlier question.

## Tests

| What | Where |
| --- | --- |
| The 11 messages of our 59 that need the link, one by one | `EarlierFactTests` |
| Earlier questions that do not name a rule, law, recalls, another car | `EarlierFactTests` |
| Every question of our sets, linked to every unlike one: the same answer as with no link, but for 12 that a person read | `WrongLinkTests` |
| 567 made questions (each part, MOT words, records, money, rights) with 8 wrong links, and each example of the first review | `WrongLinkTests` |
| Each code and each part beside words that we do not know, denied, or with another subject after it: 496 earlier chats, each with 5 follow-ups. All get the answer of no link | `WrongLinkTests` |
| "My diesel is missing" does not find the rule on the filter | `McpToolsTests` |
| The whole server, and what a save keeps | `ChatMemoryApiTests` |
| How My cars shows it | `SavedAnswers.test.tsx`, `e2e/saved.spec.ts` |
| What the page leaves out: each kind of turn between the two questions | `page.test.tsx`, `earlier.test.ts`, and one chat in `journeys/earlier-question.spec.ts` |
| The page, the 60 letters, words as text | `EarlierQuestion.test.tsx` |
| Pictures on a phone and a laptop, light and dark, and the usual checks for access | `e2e/earlier-question.spec.ts` |
| P0420, and a lump in a tyre with a car open, each with "is that dangerous?", with the real server | `journeys/earlier-question.spec.ts`. Only the AI is a stand-in, and it only chooses ids |

## The paid run

Prepared, and **not** run. It needs the owner's approval of the price first. `make evals-conversations-paid` is the test of [whole conversations](2026-12-31-whole-conversations.md), with the same limit. It now also counts the wrong links that reach an answer, and says for each one if the wrong fact came first or stood in a closed row. A wrong fact that comes first counts as a failed answer. One in a closed row does not, because the right answer is above it.

With an AI that always chooses right, which costs nothing, our own code now shows 35 of the 42 facts that the messages need. The first version showed 41, and the code before it 32. Of the 11 messages that depend on the link, 4 show what they need. The 7 missing facts are those of the seven messages under "What this gives up".

So a paid run of this code can never reach the proposed mark of [at most 10% failed](2026-12-31-whole-conversations.md): 7 of 11 fail with a perfect AI. The mark was proposed for code that uses the link more often. **The owner decides** if the run should count only wrong facts, or wait.
