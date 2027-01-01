# Embeddings against today's search (#668)

**Result:** search by embeddings with `text-embedding-3-large` meets every line of the [mark](../superpowers/plans/2027-01-01-rag-question-sets.md) that the owner approved. It shows the right rule for 93 of 100 questions that it had never seen, and today's search for 66. Of those 100, it loses none that today's search answers. **The model to use is `text-embedding-3-large`, asked for 1,536 numbers.** Nothing in the app has changed yet.

An embedding is a list of numbers that stands for what a text means. Two texts with a similar meaning get similar numbers, even when they share no words.

## Against the mark

The 169 held-back questions, scored once, for one search only.

| | Today | To reach | Embeddings | |
| --- | --- | --- | --- | --- |
| 1. Right rule in the first two, of 100 | 66 | 80 | **93** | Pass |
| 2. Right rule first, of 100 | 57 | 70 | **83** | Pass |
| 3. Only wrong rules shown, of 135 | 34 | 34 or fewer in this step | **19** | Pass |
| 4. Danger questions lost | | 0 | **0**, and all 25 are right | Pass |
| 5. Time limit questions right in the first two, of 35 | 18 | 26, and at most 2 lost | **31**, and 0 lost | Pass |
| 6. `search.json`, of 49 | 44 | 44 | **48** | Pass |

On the 100 rule questions it wins 27 and loses 0, which chance alone does not explain (sign test, two sided: less than 1 in a million). `search.json` also helped to choose the search, so line 6 is not an unseen score.

## What it does not solve

- **Questions that no passage answers.** It shows a wrong rule for 13 of 20, and today's search for 11. Counting also the questions that name no subject, 7 that rightly get nothing today now get a wrong rule, and 5 go the other way. The switch in step 8a needs 17 or fewer wrong in all, and it is now 19. The Judge (step 7c, [#674](https://github.com/olaheavy-dev/kerbscope/issues/674)) is there for this.
- **Follow-up questions.** 13 of 24 are right as typed, and 7 today. One that today answers is lost (`held-follow-012`). Step 7b ([#673](https://github.com/olaheavy-dev/kerbscope/issues/673)) rewrites them first.
- **A larger collection.** The trial has 20 passages. With thousands of recall texts the cut-off and the order must be measured again.

## How the search was chosen

Each model was tried in 124 ways: with each passage as one text or also with its short parts, alone or joined with today's word search, and with 31 cut-offs. The embeddings do not show a passage below the cut-off. The rule for choosing was in the code before the paid run: no more wrong answers than today, then the most right in the first two, then the most right first, then the fewest wrong.

On the 112 questions that may shape the search (63 of the tuning set and 49 of `search.json`):

| Search | Right first | Right in the first two | Only wrong shown | Of the 47 tuning rule questions |
| --- | --- | --- | --- | --- |
| Today | 68 | 73 | 23 | 29 |
| Small, whole passage, alone | 75 | 87 | 19 | 40 |
| Small, whole passage, joined with the word search | 76 | 85 | 18 | 38 |
| Small, with short parts, alone | 78 | 85 | 23 | 42 |
| Small, with short parts, joined (the small model's best, cut-off 0.46) | 79 | 90 | 11 | 43 |
| **Large, whole passage, alone (the winner, cut-off 0.32)** | **87** | **92** | **9** | **44** |
| Large, whole passage, joined | 80 | 89 | 13 | 42 |
| Large, with short parts, alone | 80 | 92 | 11 | 46 |
| Large, with short parts, joined | 78 | 90 | 13 | 43 |

- **Why the large model.** The plan says that the cheaper and simpler search wins, unless the other answers 4 more of the 47 tuning questions. Here the small model is cheaper and the large model's search is simpler, so that line does not settle it. Against the small model's best, the large one is ahead on all three measures, but in the first two by only 2 of 112 and by 1 of the 47. With the same simple search, it answers 44 of the 47 and the small one 40. Its extra cost is about £2 for a million questions. The small model was never scored on the held-back set.
- **Joining with the word search made the large model worse:** 90 right in the first two at best, against 92. Step 6 ([#671](https://github.com/olaheavy-dev/kerbscope/issues/671)) should join them only where a measurement shows a gain, such as for a section number.

## The three addresses

| Address | Answer | Large model, middle and slowest of 20 | Small model, middle and slowest of 20 |
| --- | --- | --- | --- |
| Default, `api.openai.com` | Works | 164 ms, 196 ms | 171 ms, 215 ms |
| United States, `us.api.openai.com` | Works | 302 ms, 1,120 ms | 310 ms, 1,063 ms |
| Europe, `eu.api.openai.com` | Refused: "401: Attempted to access resource with incorrect regional hostname. Please make your request to api.openai.com" | | |

Times are for one question, from a Mac in one short run, so they are only a guide for the server. Both are inside the 0.5 seconds of the time budget in the middle case, and the slowest calls to the United States are not.

**An answer from the United States address does not prove that our data stays there.** OpenAI's [page on data residency](https://developers.openai.com/api/docs/guides/data-residency) says that a project must be set up for it and that an account becomes eligible through its sales team. We have not confirmed either for the owner's project. That has to be checked before the Privacy words name a place. Europe needs a project and a key of its own.

## The run

- **Date:** 1 January 2027, `make evals-embeddings-paid`.
- **Cost:** £0.0013 before VAT, against a limit of £1. One question costs about £0.0000024 with the large model and £0.0000004 with the small one, from OpenAI's prices of [$0.13](https://developers.openai.com/api/docs/models/text-embedding-3-large) and [$0.02](https://developers.openai.com/api/docs/models/text-embedding-3-small) for a million tokens.
- **Sent:** 346 texts of ours: the passages with their short parts, and the questions. Anything like a number plate is hidden first, as in the app. That changed two questions, which say "im 19" and "im 2".
- **Saved:** the vectors are in `backend/tests/Kerbscope.Evals/Data/rag/vectors/`, with each number in one byte. All scores here come from those files, so `make evals` repeats them free, with no key.
- **Who wrote the questions:** AI agents wrote and labelled them, and no person has checked the labels.
- **Order of events:** the winner was written down before its held-back score was measured, but the commit with both came after, because our number plate check refused the first format of the saved files. The winner did not change in between.
