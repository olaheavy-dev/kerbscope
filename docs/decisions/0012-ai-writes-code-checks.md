# 0012. The AI writes the explaining prose, and code checks every sentence

Date: 2027-01-01
Status: Proposed

When this record is accepted it supersedes [0006](0006-warnings-first-answers.md). Until then 0006 is in force, and no text from the AI is shown.

## Context

Under [0006](0006-warnings-first-answers.md) the AI writes no part of an answer. It returns the ids of facts, and code shows our own sentences. That holds for 20 passages. With the full RAG system ([0011](0011-full-rag-on-agent-framework.md)) the corpus grows to the MOT manual, recall texts and sources that change, and every new kind of fact would need a sentence in code that a person approves. Answers also read as a list.

On 1 January 2027 the owner asked "Is a AI choosing really sustainable? Should we move to full AI writing", and chose "AI writes, code checks (Recommended)" ([#653](https://github.com/olaheavy-dev/kerbscope/issues/653)).

Free writing was tried before. Issue [#52](https://github.com/olaheavy-dev/kerbscope/issues/52) and pull request [#73](https://github.com/olaheavy-dev/kerbscope/pull/73) let the AI write and then searched its text for wrong claims. Each fix covered one more way to phrase a claim ([0005](0005-checked-facts-answers.md)). So this decision checks a structure that the AI must supply, and not free text afterwards.

## Decision

1. **Code still writes** every figure, date, amount of money, legal time limit, warning and letter. The deterministic checks (`JevVerifiers`) do not change.
2. **The AI writes the explaining prose as structured output:** a list of sentences, each with the id of the passage or checked fact that it rests on. A figure is a named slot that code fills from the checked fact. The AI types no digits.
3. **Code checks before anything shows.** A sentence is dropped when it has no source, when its id was not given to the AI, or when it holds a number, date or section that is not in its source. Each sentence shows its source.
4. **Warnings come first, in code's order,** whatever the AI wrote. This point of 0006 stays.
5. **A safety passage cannot be lost or cut short.** Passages on danger and on legal time limits carry a label in the data. When one is among the passages found, code always shows its approved short words. When the check drops a sentence that rests on such a passage, the approved words show in its place.
6. **When the check fails or the AI does not answer,** the answer of 0006 shows: all checked facts, warnings first, with no further AI call.
7. **These stay rules in code,** as in 0006: private sales, and "a check that did not run says so". On the MOT and quote routes the seller is unknown, so buyer rights passages are left out, and if nothing else is left, Kerbscope asks who sold the vehicle.
8. **A summary of a long chat gets the same treatment.** The Summarise agent returns points, each with the number of its turn, and code drops a point that names no real turn, holds a number plate, or holds a figure or date that is not in that turn. A summary helps to understand a follow-up. It is never evidence for a fact.
9. **It is proven before it is switched on.** The trial of [#278](https://github.com/olaheavy-dev/kerbscope/issues/278) runs this style against today's answers on the same questions, in a paid run that the owner approves. The mark to pass is written down first, and includes no wrong figure, date or legal claim. A person reads the failures, with questions on private sales, time limits and safety among them.
10. **The summariser has its own trial and its own mark,** written down first: the conversation sets of [#283](https://github.com/olaheavy-dev/kerbscope/issues/283), made longer, with and without the summariser, in a paid run that the owner approves. It must beat the window of recent turns on long chats without doing worse on short ones.

## Consequences

- Answers can read as prose, and a new source needs no new sentence in code.
- **A sentence can mislead with no figure in it.** The check cannot catch that. This is the largest risk of the design, and the reason for point 9.
- The 59 recordings compare every request and answer exactly, and AI prose differs from run to run. The owner chose "Check step + paid scoring (Recommended)": exact recordings stay for every step before Write, the Check step is tested free with fixed AI outputs, and real answers are scored in paid runs that the owner approves each time.
- Writing costs more output than choosing ids, so a question costs more of the £1 a day. The trial measures it, and the owner sets the limit again.
- Fetched pages now reach an AI that writes. They go in as marked data, and the attack tests get cases for passages.
- No lawyer has read today's words on the law ([#525](https://github.com/olaheavy-dev/kerbscope/issues/525)). AI prose about rights raises that risk, so an answer keeps "General information, not legal advice."

## Alternatives considered

- **Keep 0006, where the AI only chooses.** The safest, and what runs today. It does not hold for a corpus that grows and changes.
- **Free writing, with a search for wrong claims afterwards.** Tried in #73 and given up, for the reason above.
- **The AI writes, and a second AI judges the answer before it shows.** One more paid call for each answer, and a judge can miss what the writer invented. Code that checks a structure gives the same result every time.

## Sources

- The design, the owner's choices in their words, and the second review that added point 5: https://github.com/olaheavy-dev/kerbscope/issues/653
- Decisions [0005](0005-checked-facts-answers.md) and [0006](0006-warnings-first-answers.md), and what pull request #73 showed: https://github.com/olaheavy-dev/kerbscope/pull/73
- The trial that must pass first: https://github.com/olaheavy-dev/kerbscope/issues/278
- Where source passages are marked as optional today: `backend/src/Kerbscope.Agents/Harness/AnswerFacts.cs`
- Claude structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
