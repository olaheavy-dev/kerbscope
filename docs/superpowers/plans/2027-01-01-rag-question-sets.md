# The questions, the mark and the time budget for the new search (#667)

Step 2 of the RAG design (#653). It is written before any new search exists, so that the result cannot move the mark.

**Status:** the owner approved the mark on 1 January 2027: "Approve 80 and 70 (Recommended)", and for questions on time limits "Allow up to 2, if at least 26 are right (Recommended)".

## The questions

| File | Questions | Use |
| --- | --- | --- |
| `search.json` | 49 | As before. Today's rules were built with it in view |
| `rag-tuning.json` | 103 | To build and adjust the new search. Anybody may read it |
| `rag-held-back.json` | 169 | The final score only |

Each new set has five kinds of question:

| Kind | Tuning | Held back | What is right |
| --- | --- | --- | --- |
| `rule`: one of our 20 passages answers it | 62 | 100, 5 for each passage | That passage is in the first two |
| `follow`: makes sense only after an earlier question | 12 | 24 | The passage for the follow-up |
| `none`: about used cars, and no passage answers it | 10 | 20 | No passage shows |
| `unclear`: names no subject (#620) | 13 | 15 | No passage shows |
| `recall`: a kind of fault in recall texts | 6 | 10 | Gets its answers in step 8, when recalls can be searched |

**How they were made.** Two AI writers worked apart, from a list of plain topics, and were told to read nothing else. A third AI labelled 251 questions with the passages in front of it, without seeing what the writers meant. Recall questions were left out, because no passage answers them yet. It agreed with the writers on 250. For the other one, either passage counts. Five known cases from #620, #630 and #647 were added to the tuning set after that. No person has checked the labels. The name of one finance company was replaced with "my finance company".

**The rule for the held-back set.** Its test prints totals only. Nobody changes a search after reading what it got wrong there. It is scored once, for the one variant that did best on the tuning set. If that variant fails and the search is changed, a new held-back set is written first.

## Today's search

Measured with `make evals`, free. An answer shows two passages at most, so "first two" is what a person can see.

| Questions | Right rule first | Right rule in the first two | Only wrong rules shown |
| --- | --- | --- | --- |
| `search.json` (49) | not recorded | 44 | not recorded |
| Tuning, `rule` (62) | 36 | 41 | 16 |
| **Held back, `rule` (100)** | **56** | **65** | **23** |
| Held back, `follow` (24), as typed | 7 | 7 | 7 |
| Held back, `none` (20) | | | 11 |
| Held back, `unclear` (15) | | | 1 |

Of the 100 `rule` questions, 25 are on a passage that names a danger, and today 17 of them are answered. 35 are on a passage of law or advice with a time limit, and 18 are answered.

These are scores of the search alone. In the chat, a specialist, the earlier question and the choice of facts can still change what shows.

## The mark for "better"

On the held-back set, all of these:

| | Today | The new search must reach |
| --- | --- | --- |
| 1. Right rule in the first two, of 100 | 65 | 80 or more |
| 2. Right rule first, of 100 | 56 | 70 or more |
| 3. Only wrong rules shown, `rule`, `none` and `unclear` together, of 135 | 35 | Step 3: 35 or fewer. Before the switch in step 8, with the Judge: 17 or fewer |
| 4. Danger questions that are answered today and not by the new search | | 0 |
| 5. Right rule in the first two for time limit questions, of 35 | 18 | 26 or more, and at most 2 that are answered today are lost. The owner sees each lost one before the switch |
| 6. Right rule in the first two on `search.json`, of 49 | 44 | 44 or more |

- **Why 80.** 65 to 80 is 15 more right answers. If the new search wins 20 questions and loses 5, chance alone gives a result at least that uneven about 4 times in 1,000 (sign test, two sided). A gain of 5 could easily be luck.
- **Follow-ups are not in this mark.** Step 3 searches the text as typed, and the rewrite comes in step 7b (#673), which has its own mark. Step 3 reports them.
- **If two variants pass,** the cheaper and simpler one wins, unless the other answers at least 5 more of the 62 tuning questions.

## The time budget

The owner was offered 12, 20 or 30 seconds for a whole answer, with 20 as the advice, and answered: "We going all AI WE NEED TI INOORVE THE SECONDS". Read here as: the AI does the work, and answers must get faster. So the budget is the shortest of the three, and the aim for a usual question is 4 seconds in the middle case, in place of the 6 that was offered.

These are limits to build to, not measurements. When a step passes its limit, the chat does what the table of failures in #653 says.

| Step | Longest time | Known today |
| --- | --- | --- |
| Understand | 3 s | Today's first AI call may take 4 s |
| Embedding | 0.5 s | Step 3 measures it |
| Search in the database | 0.3 s | Step 6 measures it |
| Judge | 2.5 s | Choosing facts took 1.4 s in the middle case and 2.5 s at most ([run](../../evals/2026-12-28-haiku-facts.md)) |
| Write and Check | 5 s | Step 9 measures it |
| **A usual answer, all steps at their limit** | **11.3 s** | |
| **Any answer, at most** | **12 s** | Today's limit for a run is 120 s |

A summary of a long chat, or a second search, must fit in the same 12 seconds. When they have passed, the checked facts show without waiting for the AI.

Ways to save time, each to be measured in its own step and kept only if the mark still holds:

1. Search with the typed text while Understand still runs, and search again only when the rewrite differs (#673).
2. Leave the Judge out when the first passage is far ahead of the second (#674).
3. Show each sentence as soon as the Check has passed it, so that a person reads before the answer is complete (#677, #285).
4. Keep the fixed part of each prompt in the provider's cache (#677).

## Tests

`RagQuestionTests` fails when a passage has no question in a set, when a passage on danger or a time limit has fewer than 5 held-back questions, when a question repeats, and when today's scores change.
