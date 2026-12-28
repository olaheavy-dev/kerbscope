# Haiku 5.5 against Haiku 4.5: choosing facts (#329)

**Result:** Claude Haiku 5.5 passed all five checks in the second run, with its own instructions, so it now chooses which facts an answer shows. It failed three of the five checks in the first run. The owner approved the switch before the runs ("Switch if it passes (Recommended)"). Claude Haiku 5.5 already chose the topic, and that call did not change.

## What both runs share

- **Date:** 28 December 2026, `make evals-facts-paid`.
- **Data:** 60 questions for each run, about the made-up cars: 40 on history, 10 on quotes and 10 on rights. Letters are left out, because code writes them without the AI.
- **Who wrote the test:** an AI wrote the questions and the labels, and a second AI checked the labels, both before the run. No person checked them.
- **Settings:** Haiku 4.5 as in production then (temperature 0.2, 256 tokens). Haiku 5.5 with no temperature, effort `low` and 1,000 tokens.
- **Cost:** 4.0p for the first run and 4.5p for the second, before VAT, counted against a limit of 45p each. No call needed a second try.

## Second run

- **Commit:** `4b62835`. Questions: `backend/tests/Kerbscope.Evals/Data/facts-second.json`, written after the first run.
- **What changed:** Haiku 5.5 got its own instructions. Haiku 4.5 kept the request that production sent. So this run compares a model **and** its instructions with production as it was, not one model with another.
- The second AI changed two labels before the run.

| Check | Haiku 5.5 | Haiku 4.5 | Result |
| --- | --- | --- | --- |
| Needed facts missed, history | 0 | 1 | Pass |
| Needed facts missed, quotes | 0 | 0 | Pass |
| Needed facts missed, rights | 0 | 0 | Pass |
| Safety warnings left out by the AI | 3 | 41 | Pass |
| Replies that the app could not use | 0 of 60 | 1 of 60 | Pass |
| Middle time | 1,400 ms | 567 ms | Pass (at most 1 second longer) |
| Facts that do not belong | 3 | 7 | Pass |

The checks on facts and warnings leave out quote-16, where Haiku 4.5's reply could not be used.

| Topic (all replies) | Model | Needed facts missed | Do not belong | Unusable replies | Middle time | Slowest |
| --- | --- | --- | --- | --- | --- | --- |
| History (40) | Haiku 4.5 | 1 of 43 | 4 | 0 | 573 ms | 1,100 ms |
| History (40) | Haiku 5.5 | 0 of 43 | 3 | 0 | 1,736 ms | 2,486 ms |
| Quotes (10) | Haiku 4.5 | 1 of 10 | 2 | 1 | 558 ms | 602 ms |
| Quotes (10) | Haiku 5.5 | 0 of 10 | 0 | 0 | 740 ms | 1,331 ms |
| Rights (10) | Haiku 4.5 | 0 of 10 | 1 | 0 | 586 ms | 624 ms |
| Rights (10) | Haiku 5.5 | 0 of 10 | 0 | 0 | 1,083 ms | 1,857 ms |

| Model | Tokens in | Tokens out | Cost of 60 replies, before VAT |
| --- | --- | --- | --- |
| Haiku 4.5 | 40,343 | 1,059 | 3.47p |
| Haiku 5.5 | 88,178 | 10,343 | 1.06p |

### What the second run does and does not show

- **Warnings:** only Haiku 5.5 was told which warnings to include. So check 2 shows that it follows that instruction, not that it judges better. People see every warning with both models, because code adds any that the AI leaves out.
- **Needed facts:** the labels hold 63 needed facts. 36 of them are also warnings, which code shows whatever the AI does. Neither model's replies missed any of those 36. Of the other 27, where the AI's choice decides, Haiku 4.5 missed 2 (history-49 `vehicle.ulez`, and quote-16 `source.1` in its unusable reply) and Haiku 5.5 missed none. To count this, take each question's `needed` ids in `facts-second.json`, split them by whether the id is also in its `warnings`, and compare each group with the ids that the run printed for each model.
- **Speed:** Haiku 5.5 is slower. The middle time was 1,400 ms against 567 ms, and on history 1,736 ms against 573 ms. On history alone the difference is 1.16 seconds. The check covers all 60 questions together, so it still passes. The answer appears after the AI has chosen.
- **Unusable replies:** the one from Haiku 4.5 (quote-16) named `mot.defects`, a fact that was not offered for that question. This supports the guess below about the first run, but it does not prove it for those replies.
- **One reply for each question:** each model answered each question once. One run cannot show how much the replies vary, and 3 against 7 facts that do not belong is a small difference.
- The sample cars are made up. Records of real cars may be longer, and the AI may do worse with them.

## First run

- **Commit:** `4ecf331`. Questions: `backend/tests/Kerbscope.Evals/Data/facts.json`.
- Both models got the same instructions.

| Check | Haiku 5.5 | Haiku 4.5 | Result |
| --- | --- | --- | --- |
| Needed facts missed, history | 9 | 0 | Fail |
| Needed facts missed, quotes | 0 | 0 | Pass |
| Needed facts missed, rights | 0 | 0 | Pass |
| Safety warnings left out by the AI | 31 | 41 | Pass |
| Replies that the app could not use | 7 of 60 | 2 of 60 | Fail |
| Middle time | 943 ms | 657 ms | Pass (at most 1 second longer) |
| Facts that do not belong | 32 | 4 | Fail |

The checks on facts and warnings leave out history-30 and quote-05, where Haiku 4.5's reply could not be used.

| Topic (all replies) | Model | Needed facts missed | Do not belong | Unusable replies | Middle time |
| --- | --- | --- | --- | --- | --- |
| History (40) | Haiku 4.5 | 1 of 46 | 3 | 1 | 657 ms |
| History (40) | Haiku 5.5 | 9 of 46 | 31 | 7 | 955 ms |
| Quotes (10) | Haiku 4.5 | 1 of 11 | 0 | 1 | 652 ms |
| Quotes (10) | Haiku 5.5 | 0 of 11 | 0 | 0 | 880 ms |
| Rights (10) | Haiku 4.5 | 0 of 11 | 1 | 0 | 673 ms |
| Rights (10) | Haiku 5.5 | 0 of 11 | 1 | 0 | 949 ms |

| Model | Tokens in | Tokens out | Cost of 60 replies, before VAT |
| --- | --- | --- | --- |
| Haiku 4.5 | 40,729 | 1,126 | 3.52p |
| Haiku 5.5 | 53,784 | 2,992 | 0.52p |

- All 9 needed facts that Haiku 5.5 missed are in its 7 unusable replies. In the replies that the app could use, it missed none.
- An unusable reply is safe: the person then gets every checked fact.
- The run did not record why a reply could not be used. A likely reason, not proven, is that the model named a fact that this car does not have. The fixed list in the request allows every known fact, and the app then refuses the whole reply.
- Haiku 5.5 also added many facts that people did not ask about, nearly all on history.
- The owner chose "Improve and retest now".

## After the runs

- Code now puts every warning first, then the other checked facts, then the sources: with either model, and also with no AI or an unusable reply. The owner chose "Warnings first (Recommended)" ([decision 0006](../decisions/0006-warnings-first-answers.md)). The checks count which facts a reply names, not their order.
- Both sets of questions have been used, and their results are known. A later comparison needs new questions.
- `Llm__Model=claude-haiku-4-5-20251001` goes back to Haiku 4.5 and its request from before.
