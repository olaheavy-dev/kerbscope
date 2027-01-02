# 0011. Build the full RAG system on Microsoft Agent Framework workflows, with OpenAI embeddings

Date: 2027-01-01
Status: Accepted. The Judge and the Rewrite in point 1 are superseded by [0014](0014-luna-chooses-our-facts.md)
Supersedes: [0010](0010-microsoft-agent-framework.md)

## Context

Today's search matches words and groups of three letters in memory, over 20 approved passages, with many rules made by hand. The owner decided on 1 January 2027 to replace it before launch: "I think we need embeddings for this this method was never going to work" ([#645](https://github.com/olaheavy-dev/kerbscope/issues/645)). RAG means that the chat first finds the right checked passage, and then answers from it. An embedding is a list of numbers for a text: two texts with a close meaning get numbers that are close.

The design is in [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). On 1 January 2027 the owner decided: "We go full MAF , open Ai embedding models". MAF is Microsoft Agent Framework. A second design review checked #653 against the code and the official sources, its findings were worked in, and the owner approved the corrected design the same day.

[0010](0010-microsoft-agent-framework.md) chose the framework for the two calls to the AI and said "Workflows: not now". It named when to look again: "when a run must pause for a saved approval". The full RAG system needs a path with a loop, and an approval that survives a restart, so that time has come.

## Decision

1. **The path of a question is one MAF workflow** (`Microsoft.Agents.AI.Workflows`, at the version of `Microsoft.Agents.AI` that we run, 1.29.0 today). It replaces the `switch` in `KerbscopeMultiAgentOrchestrator`. Its steps, in order: Summarise, Understand, Lookup, Retrieve, Judge, at most one Rewrite and second search, then CheckedFacts, Write, Check and Approval. #653 has the graph.
2. **Each AI step is a `ChatClientAgent`** that uses our metered client as it is (`UseProvidedChatClientAsIs`), with no tools, no logger and no tracing, as in 0010. Our two chat clients still read the instructions that an agent sends.
3. **Nobody may add `UseOpenTelemetry` to any agent.** This rule of 0010 stays, with its tests. No tracing of the framework is switched on for the workflow either, and step 7 of #653 adds the test for that.
4. **The search is a step in the workflow, not a tool of an agent,** and MAF's `TextSearchProvider` is not used. It builds the search text by joining the request messages, so it cannot take our rewritten text, and it hides an error of the search as "no results".
5. **History between turns is ours.** We still pass no session to an agent. A Summarise agent may carry points from earlier turns, as structured output that code checks. It goes live only after its own trial ([0012](0012-ai-writes-code-checks.md) and step 9 of #653).
6. **Embeddings come from OpenAI,** through `IEmbeddingGenerator` from `Microsoft.Extensions.AI`. We start with `text-embedding-3-small` at its normal 1,536 dimensions, which fits pgvector's index as a plain `vector(1536)`. The trial in step 3 of #653 can change the model. Every row records its model. A change of model is one line in the register and a new generation of rows. A change of OpenAI's address is one line in the register, with no new embeddings. Neither needs a new record.
7. **A person's question goes to OpenAI only with the plate taken out,** and the rewritten search text has the plate taken out again. The Privacy page says so before the search is switched on, in words that the owner approves.
8. **Embedding calls count against the £1 a day,** through a metered generator with a time limit and no retries of its own. The ingestion job is a separate program, so it has its own cap for each run. A question is never kept in the cache of embeddings.
9. **Storage is PostgreSQL with pgvector, as [0004](0004-rag-corpus-and-hybrid-retrieval.md) chose,** with tables made by EF Core migrations in the separate step ([0008](0008-tables-in-a-separate-step.md)) and all access through EF Core. Our approved passages stay in the repository as the source of truth. Recall texts get their own table with half-size vectors (`halfvec(1536)`).
10. **A refresh writes a new generation beside the live one,** checks it, and then moves one pointer. It runs as its own short job, not in the API. A changed official source never replaces approved words: the passage keeps showing with its date until a person has reviewed it. Recalls are the exception to the new generation: they are updated row by row, because a full generation each day would write about 18,000 rows again for a handful of changes.
11. **Today's search stays in the code as the fallback.** When the database does not answer, it answers from memory as it does now. When OpenAI does not answer, the word search answers alone. An outage never shows as "nothing fits".
12. **A paused approval is a workflow checkpoint in our own PostgreSQL table,** through MAF's `JsonCheckpointStore`. A checkpoint can hold a question and a draft letter, so it is personal data: it is deleted when the run ends or after a set number of days, and with the account. Only the person who started a run may resume it.
13. **Each part goes live behind its own switch.** The workflow first carries today's path with all recordings unchanged. The new search is switched on only if it beats a mark that is written down first and loses no safety answer.
14. **Our code keeps the rest,** as in 0010: taking plates out, the daily limit, the records of calls, which tools each specialist may use, and at most one handover. Every sentence and figure stays ours until [0012](0012-ai-writes-code-checks.md) is accepted.

The owner approved all of this with #653. Points 2, 3 and 14, and passing no session in point 5, carry over from 0010.

## Consequences

- **More AI calls for a question.** A usual question makes three (Understand, Judge, Write), where today there are two. The most is six, in a long chat whose first search finds nothing. Until Write is live, the agent that chooses facts takes its place.
- **A second AI company receives questions.** OpenAI does not use the text for training. It can keep it up to 30 days in its logs, with the exceptions that its page names, and its default region promises no place of processing. The owner chose "try global, eu, us": step 3 tries the three addresses, and the Privacy words follow the result.
- **The measured costs in 0010 still stand:** a workflow added about 115 KB for each question and one more package, ended quietly when the person left, and wrapped our errors in its own. Code must undo the last two. The 59 recordings are the test that nothing else moved.
- **Memory is the main risk to running it.** The API has 512 MB, and 475 MB, with a peak of 479, is recorded in use before the AI, the connections to the database and the traces are counted ([PRODUCTION.md](../architecture/PRODUCTION.md)). The second review advised a trial build first. The owner chose "Add packages, measure later", so memory is measured at steps 7 and 8. If the API does not fit then, a larger limit is a running cost for the owner to decide.
- **Four new packages,** which the owner approved: OpenAI's .NET client, `Microsoft.Extensions.AI.OpenAI`, `Pgvector.EntityFrameworkCore` and `Microsoft.Agents.AI.Workflows`.
- **More to run:** an ingestion job with its own memory limit and database login, new rights for the app's database role, and the `vector` extension on the production database, which is still to confirm.
- **An update of the framework has to pass all of the tests,** as before. MAF needs the same workflow shape to resume a checkpoint, so a release must say what happens to a paused run from the release before.
- Point 4 of 0010, "The AI still only chooses from fixed lists", holds for every answer until [0012](0012-ai-writes-code-checks.md) is accepted. The Understand step returns a search text from step 7 of #653 on. That text is searched and never shown.

## Alternatives considered

- **Keep the `switch`, and add the search beside it.** Smaller, and 0010 measured what a workflow costs. But the loop with one retry, a step that can be tested alone, and an approval that survives a restart are what a workflow is for.
- **MAF's `TextSearchProvider`, or the search as a tool that an agent calls.** Less code of ours. But it cannot take the rewritten text, it hides an outage, and an agent that picks its own tools can loop without a hard limit.
- **An embedding model on our own server.** #645 asked for this comparison. No second company would see a question, but the API has no memory to spare, and the owner chose OpenAI.
- **`text-embedding-3-large` at its normal size.** It does not fit pgvector's index as a `vector`, and costs about six times more. It must first show in the trial that it finds more.
- **OpenAI's Europe region from the start.** The owner first chose it. OpenAI's page says that an organisation must contact its sales team to become eligible, so the owner chose to launch without it. A move later is a new OpenAI project and a changed address, with no new embeddings.
- **A separate vector database.** Rejected in 0004, and at thousands of rows one PostgreSQL holds all of it.

## Sources

- The design, the owner's choices in their words, and both reviews: https://github.com/olaheavy-dev/kerbscope/issues/653
- The owner's decision to replace the search: https://github.com/olaheavy-dev/kerbscope/issues/645
- MAF at the version in use, read in its source (`src/Microsoft.Agents.AI/TextSearchProvider.cs`, `src/Microsoft.Agents.AI.Workflows/Checkpointing/`, `samples/03-workflows/`): https://github.com/microsoft/agent-framework/tree/dotnet-1.29.0/dotnet
- Workflows: https://learn.microsoft.com/agent-framework/workflows/
- Checkpoints: https://learn.microsoft.com/agent-framework/workflows/checkpoints
- OpenAI embeddings, sizes and input limits: https://developers.openai.com/api/docs/guides/embeddings
- OpenAI prices: https://developers.openai.com/api/docs/pricing
- OpenAI, what is kept and for how long: https://developers.openai.com/api/docs/guides/your-data
- OpenAI regions: https://developers.openai.com/api/docs/guides/data-residency
- pgvector, index limits of 2,000 dimensions for `vector` and 4,000 for `halfvec`: https://github.com/pgvector/pgvector
- The memory figures: [PRODUCTION.md](../architecture/PRODUCTION.md)
- The measured costs of a workflow: [0010](0010-microsoft-agent-framework.md) and its [plan](../superpowers/plans/2026-12-30-agent-framework.md)
