# 0013. Search by meaning, with named sections found by code

Date: 2027-01-01
Status: Accepted

Takes the place of point 3 of [0004](0004-rag-corpus-and-hybrid-retrieval.md). The other points of 0004 stand.

## Context

0004 asks for two searches in PostgreSQL, by words and by meaning, joined by reciprocal rank fusion. It left the proof for later: "to be validated". It rejected a search by meaning alone, because exact references such as "Section 99" can get lost.

Two tests have now been made, on 112 questions and our 20 passages:

- The [trial](../evals/2027-01-01-embedding-trial.md) chose OpenAI's `text-embedding-3-large`. Joining it with today's word search made it slightly worse.
- The [second test](../superpowers/plans/2027-01-01-rag-database-search.md#the-test-of-the-databases-words) joined it with PostgreSQL's own word search, in four ways. The rule for winning was written first. Meaning alone had the right rule in the first two for 91 questions, and no joined way had more. The joined ways showed only wrong rules for 15 to 28 questions, and meaning alone for 10.

0004 was right about exact references: meaning alone put section 100 before section 99 for "Section 99 voluntary termination 50%". So a named section was put first, for every way alike. That was added after a first run of the second test, and did not change which way won. Meaning alone had 92 in the trial. It has 91 here, because passages for another situation are now left out or moved (#626).

## Decision

1. The new search finds passages by meaning, with pgvector.
2. Code finds a section that the question names, and puts it first.
3. There is no word search in the database. Today's search, which reads words, stays as the fallback when OpenAI or the database does not answer, as [0011](0011-full-rag-on-agent-framework.md) has it.

The owner chose "Yes, meaning plus named sections (Recommended)" on 1 January 2027, over "No, join both as decision 0004 says". The second test was the owner's own choice: "Test the database's words first".

## Consequences

- One query for each question, and less to keep fast and correct.
- The column `search_words` and its index stay, unused, so a word search can be added with no change to the tables.
- Code finds sections, regulations and the names of the Acts. An MOT item such as "1.1.14" and a category such as "Cat S" depend on meaning alone. The 8 of the 112 questions that name one have the right rule first, but the whole MOT manual has many items with similar numbers. So #679 must measure them.
- The test is small: 112 questions, 20 passages, and labels written by AI. Each new collection, such as recalls (#675) and the whole MOT manual (#679), brings its own questions. The choice is measured again there, because exact words may matter more in a larger collection.

## Alternatives considered

- **Joined, all words of the question must match:** the same number right, and 5 more questions with only wrong rules.
- **Joined, any word may match:** 8 or 9 fewer right, and 2 questions on a danger lost.
- **Meaning alone, with nothing for exact references:** confuses sections next to each other.

## Sources

- `backend/tests/Kerbscope.Evals/PostgresWordsTests.cs` repeats the second test.
- PostgreSQL 17, ranking search results: https://www.postgresql.org/docs/17/textsearch-controls.html#TEXTSEARCH-RANKING
- pgvector: https://github.com/pgvector/pgvector
