# Plan: search by meaning in the database (step 6 of #653, #671)

**Goal:** a question in the chat finds its passage by meaning, in PostgreSQL. Built and switched off: visitors stay on today's search until step 8a (#675).

**No test in this plan costs money.** They use the vectors that the trial saved, or a stand-in for OpenAI.

## What changes from the approved design

1. **No word search in the database.** Decision 0004, point 3, asked for a search by meaning and by words, joined, and so did #653 and #671. The [trial](../../evals/2027-01-01-embedding-trial.md) came later, and joining with today's word search did not help. PostgreSQL's own word search was not tried then. The owner chose "Test the database's words first" on 1 January 2027, over "Meaning only (Recommended)" and "Keep both joined". [That test](#the-test-of-the-databases-words) did not help either, so decision [0013](../../decisions/0013-search-by-meaning.md) replaces point 3.
2. **One fallback.** When OpenAI or the database does not answer, today's search answers from memory. Decision 0011, points 9 to 11, allows it: one line in the register. The column `search_words` stays unused.
3. **Recalls are not searched yet.** #653 puts the search over recall texts in step 8, with its own question set. The rule "recalls that are not about cars come last, or not at all" moves from #671 to #675.
4. **No index for vectors is used for passages.** The criterion "each query uses its index" becomes "the query reads every live passage, and its time is measured". With 20 passages that is exact and fast. In the review's trial, PostgreSQL read the whole table even with 10,000 rows, in 8 to 42 ms. Look again when step 10 brings the whole MOT manual.

## The situation of a passage

Some passages say for which situation they are, such as the 14 days for a car bought at a distance (#626). The search of the trial ignored that: in 6 of the 112 questions it showed such a passage to a person in another situation. One had bought from a dealer.

So the same rule as today applies after the search: a passage for another situation is left out, and one that can only come second comes after another rule of law. Measured on the 112 questions, with the saved vectors:

| Search | Right first | Right in the first two | Only wrong shown | Passage of another situation shown |
| --- | --- | --- | --- | --- |
| Today | 68 | 73 | 23 | 0 |
| The trial's winner | 87 | 92 | 9 | 6 |
| With the rule | 85 | 91 | 10 | 0 |
| **With the rule, and a named section first** | **86** | **91** | **10** | **0** |

The first version of this table gave the last row as 87, 92 and 9. That was measured with a shorter copy of the rule. The whole rule costs one question: "bought online with credit card, dealer gone bust" gets the 30 days and the 14 days first, and section 75 third. Today's search does the same ([#647](https://github.com/olaheavy-dev/kerbscope/issues/647)).

The rule is now `HybridRrfRanker.ForTheSituation`, which both searches use.

**A section that the question names comes first,** as in today's search. Decision 0004 warned that a search by meaning confuses exact references, and it did: "Section 99 voluntary termination 50%" found section 100 first and 99 second. So code finds a named section, also below the cut-off, and meaning orders the rest. Only 3 of the 112 questions name a section by number, so unit tests cover more forms.

The rule of the situation and the named section both change the search, so the held-back questions that scored the winner cannot score it again: step 8a (#675) writes a new held-back set first.

## The test of the database's words

Free, with the saved vectors, the 20 passages in a real PostgreSQL 17, and the same 112 questions. The held-back set is not used.

**Four ways,** each joined with the search by meaning (cut-off 0.32) by reciprocal rank fusion with k = 60, and then the rule of the situation: a passage must have all words of the question or only one of them, and it is ranked by `ts_rank` or by `ts_rank_cd`. Words give at most 5 passages, as in the trial. The text is the column `search_words` as it is.

**The rule, written before the first result.** Joined wins only when one of the four, against meaning alone (92 in the first two, 87 first, 9 only wrong, 0 of another situation):

- has the right rule in the first two for at least 95 questions, which is 3 more,
- shows only wrong rules for no more than 9,
- and loses no question on a danger that meaning alone answers.

If more than one does, the one with the most in the first two, then the most first. Otherwise meaning alone wins, because it is simpler, and a short record replaces point 3 of decision 0004. Four ways on 112 questions can win by luck, so 3 more is the least that counts.

**The result, 1 January 2027: meaning alone wins.** `PostgresWordsTests` repeats it.

| Search | Right first | Right in the first two | Only wrong shown | Danger questions lost |
| --- | --- | --- | --- | --- |
| **Meaning alone** | **86** | **91** | **10** | |
| Joined, all words, either ranking | 86 | 91 | 15 | 0 |
| Joined, any word, `ts_rank` | 75 | 83 | 27 | 2 |
| Joined, any word, `ts_rank_cd` | 72 | 82 | 28 | 2 |

Each row has the rule of the situation and a named section first. The second was added after a first run, for all rows alike. Without it, each row has the same numbers in the first two, only wrong and lost, and 1 or 2 fewer right first.

The rule above was written when meaning alone stood at 92, so it asks for 95. Against the corrected 91 it would ask for 94. No way gets more than 91, so the outcome is the same.

## How a question is searched

1. **A door of its own.** `IGuideSearch`, called only where the chat searches for the person's question. Everything else stays on today's search: the lookup by section, letters, the second look at an earlier question, `/v1/knowledge/search` and the tool for other programs. So nobody but our chat can make us pay.
2. **The chat hands over the text with the plate hidden,** because only the chat knows the plate of the open car. A plate with an unusual shape is found only that way.
3. **One vector from OpenAI,** counted against the £1 a day, with no second try.
4. **One query:** every passage of each live generation, with its likeness, which is 1 minus the cosine distance.
5. **Is the database complete?** Each passage of this release must be there once, with the same hash and the model in use. If one is missing, differs or is extra, today's search answers the whole question. So a release whose job has not run yet never loses a passage. The hash is the one that the job writes, from one shared function.
6. **In code:** a section that the question names first, then at least 0.32 alike, the most alike first, then by section. Then the rule of the situation. The words that people read come from the app's own files.
7. **When anything in 3 to 5 fails,** today's search answers, and the log says which part failed, with no word of the question. "Nothing is alike enough" is an answer and not a failure.

**Time:** one limit of 0.8 seconds over the daily limit's first write, the vector and the query together, as the [time budget](2027-01-01-rag-question-sets.md#the-time-budget) has it (0.5 and 0.3). The wait ends then, also when the database hangs. The second write of the daily limit does not hold up the answer. Only when the person left, or the whole run reached its limit, does the search stop with no fallback.

**Order of a release:** the site first, then the job, as `tools/release.sh` does. In between, today's search answers.

## The counted generator

`MeteredEmbeddingGenerator` sets the most that the call can cost aside in `AiDailyLimit`, calls, and settles with the count that OpenAI gives. A call that ended with no count keeps the most.

It also counts the visitor's question with `IPaidQuestionCount`, as `MeteredChatClient` does. That counts once for each request, so nobody pays twice. A search that was given up can end after the chat's own call has begun, so the place goes back only when no call of the question needs it. It is needed because a topic button can skip the AI calls. When the visitor's questions or the £1 are used up, no vector is asked for.

## The switch

`GuideSearch:IsOn`, false by default and in production. Off: no client, no key needed, no query. On: the server needs OpenAI's key and the database, and does not start without them. It names the missing setting. The daily limit is then registered too when there is no key for the other AI.

## Cases and tests

| Case | Test |
| --- | --- |
| Switch off: all recordings are as before, and a server without OpenAI's key starts | `AiRecordingTests`, a start test |
| On, without the key or the database: no start, and the setting is named. On, with only OpenAI's key: calls are counted | Start tests |
| The search in a real database gives the result of the table above, question by question | The saved vectors and the 112 questions. The held-back set is not used |
| A section that the question names comes first, also below the cut-off | Unit test: "Section 99", "s.22", "reg 29" and "CRA 23" |
| A passage of another situation does not show, also for a question from a dealer's customer | Unit test on `tune-rule-046` and the cases of #626 |
| Counts against the £1, is refused when it is spent, a call with no count keeps the most, a visitor's question counts once | `MeteredEmbeddingGeneratorTests` |
| OpenAI fails or waits. The database is stopped, frozen, slow, empty or has no rights. Each time: today's answer within the limit, never "nothing fits" | Stand-ins, and a real database |
| A passage is missing, differs, is extra, or has another model: today's answer | Tests on a real database |
| Nothing is alike enough: no passage, and no fallback | Unit test |
| The generator never sees a plate: YP17 KRI, and an old plate with no general shape that belongs to the open car | Test through the chat |
| A person's question is never in a table or a log | Test on a real database, and of the log |
| The person leaves: the work stops and nothing falls back | Unit test |
| Letters, the lookup by section, the earlier question, the endpoint and the tool for other programs never ask for a vector | `GuideSearchRouteTests`, and `EarlierFactTests` for the earlier question. The endpoint uses `IRagKnowledgeStore`, which cannot reach OpenAI |
| One command for each search | As the other query tests |

One question of the 112 is only 0.00006 from the cut-off, so a live vector can give another result there than the saved one.

## Loading: the fixed questions in the job

The owner's rule is "Make sure we set up a proper job for anything we are loading". Passages and recalls are loaded by the job of #670. This step adds to it, as #671 asks: before a new generation shows, a small fixed set of questions must still find its passages.

- **Which:** one question for each of the 20 passages, in `backend/data/rag-seed/questions.json`, which is in the image. They come from the questions that may shape the search, never from the held-back ones. Most are from `search.json`. Two are from the tuning set: the one in `search.json` for section 9 does not find its passage, and of the two for section 24 one finds it in second place and the other is only 0.05 more alike than the next passage. Their vectors are kept in the cache, because they are our own texts.
- **How:** before the first source of a run shows, all are asked of all passages of the release together, in memory, with the same rules as the search. A source alone would prove nothing, because most have one passage, and it would always come first. So a changed source cannot push out the passage of another one unseen.
- **When it passes:** the passage is one of the two that an answer shows.
- **The first load** needs no rule of its own. The first version of this plan asked after each source, and all 20 after the last one. Asking once, before anything shows, is simpler, and the search uses only a whole release anyway.
- **When one is lost,** or OpenAI does not answer, none of our passages changes and no old one goes. The run of each source is written down as failed and names the question. The recalls are loaded as usual.
- **Tests:** `RagIngestionTests` on a real database, for a question whose passage changed, one whose passage is pushed out by others, a refused file, a service that fails, a lock that is lost, and that each passage has one question. `DatabaseStepTests` holds that the job asks them. `MeaningSearchScoreTests` runs the real job with the real vectors.

## Measured

On 2 January 2027, on a Mac, with a real PostgreSQL 17 and a stand-in for OpenAI that answers at once:

| | Result |
| --- | --- |
| The query, 20 passages | 0.2 ms |
| The query, 5,000 passages | 20 ms |
| A whole answer in the middle case, switch off and on | 3.8 ms and 4.4 ms |
| The first answer after a start, switch off and on | 66 ms and 159 ms |
| Memory of the API after 150 questions, switch off and on | 206 MB and 212 MB |

OpenAI's own time comes on top: 164 ms in the middle case in the [trial](../../evals/2027-01-01-embedding-trial.md). The memory is one run on a Mac, so step 8a measures it again on Linux.

## Pull requests

1. This plan, the test of the words, the decision record, and the rule of the situation in a place that both searches use.
2. The counted generator and the new search, with the switch.
3. The fixed questions in the job.

None changes the server's setup.

## Review

A fresh agent reviewed the first version on 1 January 2027, before any code. It found four P1, six P2 and three P3. All are worked in above.
