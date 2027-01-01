# The questions, the mark and the time budget for the new search (#667)

Step 2 of the RAG design (#653). It is written before any new search exists, so that the result cannot move the mark.

**Status:** the owner approved the mark on 1 January 2027: "Approve 80 and 70 (Recommended)", and for questions on time limits "Allow up to 2, if at least 26 are right (Recommended)".

## The questions

| File | Questions | Use |
| --- | --- | --- |
| `search.json` | 49 | As before. Today's rules were built with it in view |
| `rag/tuning.json` | 78 | To build and adjust the new search. Anybody may read it |
| `rag/held-back.json` | 169 | The final score only |

Each new set has five kinds of question:

| Kind | Tuning | Held back | What is right |
| --- | --- | --- | --- |
| `rule`: one of our 20 passages answers it | 47 | 100, 5 for each passage | That passage is in the first two |
| `follow`: makes sense only after an earlier question | 11 | 24 | The passage for the follow-up |
| `none`: about used cars, and no passage answers it | 6 | 20 | No passage shows |
| `unclear`: names no subject (#620) | 10 | 15 | No passage shows |
| `recall`: a kind of fault in recall texts | 4 | 10 | Gets its answers in step 8, when recalls can be searched |

**How they were made.** Two AI writers worked apart, from a list of plain topics, and were told to read nothing else. A third AI labelled 251 questions with the passages in front of it, without seeing what the writers meant. Recall questions were left out, because no passage answers them yet. It agreed with the writers on 250. For the other one, either passage counts. Five known cases from #620, #630 and #647 were added to the tuning set after that. A fourth AI then read every question and label in both sets: it found none wrong, and one held-back label that was too narrow, which now takes two passages. No person has checked the labels.

**Twins.** The two writers sometimes wrote nearly the same question. 25 tuning questions that were at least 0.55 alike to a held-back one were taken out, and a test fails when one comes back. Likeness counts shared groups of three characters, so two questions can still mean the same in other words. Two held-back questions are as alike to one in `search.json`, which can only help today's search.

The name of one finance company was replaced with "my finance company".

**The rule for the held-back set.** Its test prints totals only. Nobody changes a search after reading what it got wrong there. It is scored twice at most:

1. **At the end of step 3 (#668),** for the one variant that did best on the tuning set and `search.json`.
2. **Before the switch in step 8 (#675),** for the finished path with the Judge.

When a run fails and the search is changed, or when somebody changes a search because of a question that was lost here, a new held-back set is written before the next score.

## Today's search

Measured with `make evals`, free. An answer shows two passages at most, so "first two" is what a person can see.

| Questions | Right rule first | Right rule in the first two | Only wrong rules shown |
| --- | --- | --- | --- |
| `search.json` (49) | not recorded | 44 | not recorded |
| Tuning, `rule` (47) | 26 | 29 | 14 |
| **Held back, `rule` (100)** | **57** | **66** | **22** |
| Held back, `follow` (24), as typed | 7 | 7 | 7 |
| Held back, `none` (20) | | | 11 |
| Held back, `unclear` (15) | | | 1 |

Of the 100 `rule` questions, 25 are on a passage that names a danger, and today 17 of them are answered. 35 are on a passage of law or advice with a time limit, and 18 are answered.

These are scores of the search alone. In the chat, a specialist, the earlier question and the choice of facts can still change what shows.

## The mark for "better"

On the held-back set, all of these:

| | Today | The new search must reach |
| --- | --- | --- |
| 1. Right rule in the first two, of 100 | 66 | 80 or more |
| 2. Right rule first, of 100 | 57 | 70 or more |
| 3. Only wrong rules shown, `rule`, `none` and `unclear` together, of 135 | 34 | Step 3: 34 or fewer. Before the switch in step 8, with the Judge: 17 or fewer |
| 4. Danger questions that are answered today and not by the new search | | 0 |
| 5. Right rule in the first two for time limit questions, of 35 | 18 | 26 or more, and at most 2 that are answered today are lost. The owner sees each lost one before the switch |
| 6. Right rule in the first two on `search.json`, of 49 | 44 | 44 or more |

- **What the owner saw.** The whole table, rows 3 and 6 included, was shown with the question. It gave today's scores as 65, 56 and 35. Two corrections after the review (one label, one name) made them 66, 57 and 34. The figures to reach did not change, except that "no more wrong rules than today" is now 34.
- **Rows 4 and 5** compare question by question (`RagQuestions.LostAsync`), because a total can hide a lost answer behind a won one. It returns ids. The owner reads the lost questions, and the agent that tunes the search does not.
- **Why 80.** 66 to 80 is 14 more right answers. If the new search wins 20 questions and loses 5, chance alone gives a result at least that uneven about 4 times in 1,000 (sign test, two sided). A gain of 5 could easily be luck.
- **Follow-ups are not in this mark.** Step 3 searches the text as typed, and the rewrite comes in step 7b (#673), which has its own mark. Step 3 reports them.
- **If two variants pass,** the cheaper and simpler one wins, unless the other answers at least 4 more of the 47 tuning questions.

## The time budget

The owner was offered 12, 20 or 30 seconds for a whole answer, with 20 as the advice, and answered: "We going all AI WE NEED TI INOORVE THE SECONDS". Read here as: the AI does the work, and answers must get faster. So the budget is the shortest of the three, and the aim for a usual question is 4 seconds in the middle case, in place of the 6 that was offered.

These are limits to build to, not measurements. When a step passes its limit, the chat does what the table of failures in #653 says.

| Step | Longest time | Known today |
| --- | --- | --- |
| Lookup and the checks in code | 0.1 s | |
| Understand | 3 s | Today's first AI call may take 4 s |
| Embedding | 0.5 s | Step 3 measures it |
| Search in the database | 0.3 s | Step 6 measures it |
| Judge | 2.5 s | Choosing facts took 1.4 s in the middle case and 2.5 s at most ([run](../../evals/2026-12-28-haiku-facts.md)) |
| Write and Check | 5 s | Step 9 measures it |
| **A usual answer, all steps at their limit** | **11.4 s** | |
| **Any answer, at most** | **12 s** | Today's limit for a run is 120 s |

- **The 12 seconds start when the records of the car are ready.** One request to DVLA or DVSA may take 15 seconds (`GovUkRequest.cs`), and that limit does not change here. Records that we already hold cost no wait.
- **Rewrite** has 1.5 s. A second search with its Judge then takes 4.8 s at most (1.5, 0.5, 0.3 and 2.5), so "none fits" after both tries comes within 11.2 s. When the second search finds something, Write gets the time that is left.
- **Summarise** has 2 s, and is made after an answer has shown, ready for the next question, so that nobody waits for it. Step 9b (#678) tests this.
- **When 12 seconds have passed,** the checked facts show without waiting for the AI.

Ways to save time, each to be measured in its own step and kept only if the mark still holds:

1. Search with the typed text while Understand still runs, and search again only when the rewrite differs (#673).
2. Leave the Judge out when the first passage is far ahead of the second (#674).
3. Show each sentence as soon as the Check has passed it, so that a person reads before the answer is complete (#677, #285).
4. Keep the fixed part of each prompt in the provider's cache (#677).

## Tests

`RagQuestionTests` fails when a passage has no question in a set, when a passage on danger or a time limit has fewer than 5 held-back questions, when a label names a passage that does not exist, when a question repeats or a tuning question is nearly a held-back one, and when today's scores change.
