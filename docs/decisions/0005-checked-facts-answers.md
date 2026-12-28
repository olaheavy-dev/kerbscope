# 0005. Build answers from checked facts

Date: 2026-12-24
Status: Accepted

## Context

Issue [#52](https://github.com/olaheavy-dev/kerbscope/issues/52): AI text reached the browser without a check, so invented figures looked verified. The first fix, in pull request [#73](https://github.com/olaheavy-dev/kerbscope/pull/73), let the AI write the answer and searched it for claims that the tool results did not support. When the redesign was planned, Codex had raised 20 P1 findings on that pull request, and each fix covered one more way to phrase a claim ([plan](../superpowers/plans/2026-12-24-checked-facts-answers.md)). There is always another phrasing.

## Decision

The AI writes no part of an answer.

1. Code turns each tool result into a fact with a fixed id and a sentence (`AnswerFacts`). A retrieved passage is a fact too, labelled with its section and licence.
2. The AI receives the question and the facts, and returns only fact ids in the order to show them. The request uses [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) with one fixed schema.
3. Code checks every id (`FactSelection`), adds any warning the AI left out, puts checked results before source passages, and puts each sentence on its own line. An invalid choice or a provider error shows all the checked facts.
4. The AI is not called for a letter, for a private or unclear seller, or when there are fewer than two facts.
5. A check that did not run says so: MOT history, mileage without a history, and fault codes that were not looked up.
6. On the MOT and quote routes the seller is unknown, so buyer rights passages are left out. If nothing else is left, Kerbscope asks who sold the vehicle.

**Update, 25 December 2026 ([#116](https://github.com/olaheavy-dev/kerbscope/issues/116)):** one earlier AI call now chooses which specialist answers. It runs before the letter and seller checks, so point 4 now covers only the call that chooses facts. The new call returns only an id from a fixed list, so the rule above still holds: the AI writes no part of an answer.

**Update, 28 December 2026 ([#329](https://github.com/olaheavy-dev/kerbscope/issues/329)):** every fact that is always shown (a warning) now comes first, in the fixed order of the ids, in every answer: with either model, when the AI chose no facts, and when its reply could not be used. After the warnings come the other checked facts, in the AI's order when it chose them and in the order of the ids when it did not, and then the sources. So point 2's order now applies only after the warnings. Before, a warning that the AI chose stayed where the AI put it, and the new model, Claude Haiku 5.5, chooses nearly all of them itself ([result](../evals/2026-12-28-haiku-facts.md)). The owner chose "Warnings first (Recommended)".

## Consequences

- No text that the AI returns is shown, so it cannot state a wrong figure, date or legal claim.
- Answers read as a list of plain sentences, not as conversation. The AI adds relevance and order only.
- A mistake in one of our own sentences is shown as written, so sentence wording needs review ([#57](https://github.com/olaheavy-dev/kerbscope/issues/57)).
- The answer appears all at once. No AI text streams.
- A new kind of fact needs a sentence in code and an id in the schema.

## Alternatives considered

- **Keep searching free text for wrong claims:** keeps conversational answers, but each new phrasing can get past the patterns.
- **Remove the AI from answers:** simpler and free to run, but every question about a car would get the same answer in the same order.

## Sources

- Issue #52: https://github.com/olaheavy-dev/kerbscope/issues/52
- Pull request #73 and its review: https://github.com/olaheavy-dev/kerbscope/pull/73
- Claude structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
