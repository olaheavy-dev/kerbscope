# 0006. Build answers from checked facts, with warnings first

Date: 2026-12-28
Status: Accepted
Supersedes: [0005](0005-checked-facts-answers.md)

## Context

[0005](0005-checked-facts-answers.md) says that the AI writes no part of an answer. It only returns the ids of the facts to show, in the order to show them. Code added a warning that the AI left out, but a warning that the AI chose stayed where the AI put it.

In the comparison for issue [#329](https://github.com/olaheavy-dev/kerbscope/issues/329), Claude Haiku 5.5 chose nearly all the warnings itself, so a warning could appear below an ordinary fact ([result](../evals/2026-12-28-haiku-facts.md)). The owner chose "Warnings first (Recommended)" over the AI's order.

## Decision

The AI still writes no part of an answer. Points 1 and 3 to 6 keep the rules of 0005. The order in points 2 and 3 is new.

1. Code turns each tool result into a fact with a fixed id and a sentence (`AnswerFacts`). A retrieved passage is a fact too, labelled with its section and licence.
2. The AI receives the question and the facts, and returns only fact ids. The request uses [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) with one fixed schema.
3. Code checks every id and sets the order (`FactSelection`):
   - First, every warning, in the fixed order of the ids. A warning is a fact that is always shown, also when the AI left it out.
   - Then the other checked facts, in the AI's order.
   - Then the source passages.

   After an invalid choice or a provider error, or without an AI, all the checked facts show: the warnings first, then the others in the order of the ids. The order is the same for every AI model.
4. One earlier AI call chooses which specialist answers, and returns only an id from a fixed list ([#116](https://github.com/olaheavy-dev/kerbscope/issues/116)). The call that chooses facts is not made for a letter, for a private or unclear seller, or when there are fewer than two facts.
5. A check that did not run says so: MOT history, mileage without a history, and fault codes that were not looked up.
6. On the MOT and quote routes the seller is unknown, so buyer rights passages are left out. If nothing else is left, Kerbscope asks who sold the vehicle.

## Consequences

- A person sees the warnings at the top of every answer, and a change of AI model cannot move them.
- The AI decides only which other facts show, and their order.
- An answer can open with a warning that is not what the person asked about.
- The consequences of 0005 still hold: no text from the AI is shown, answers read as a list of plain sentences, our own sentences need review, no AI text streams, and a new kind of fact needs a sentence in code and an id in the schema.

## Alternatives considered

- **Keep the AI's order:** the fact closest to the question can come first, but the place of a warning then depends on the model.
- The alternatives in 0005, for the same reasons.

## Sources

- Issue #329: https://github.com/olaheavy-dev/kerbscope/issues/329
- The comparison of the two models: [2026-12-28-haiku-facts.md](../evals/2026-12-28-haiku-facts.md)
- Decision 0005 and its sources: [0005-checked-facts-answers.md](0005-checked-facts-answers.md)
- Claude structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
