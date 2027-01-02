# The database

Kerbscope keeps six things in PostgreSQL: the day's AI cost, the answer ratings, the ratings counted each day, saved cars and conversations, DVSA's recall file, and the passages that the new search will read ([below](#the-tables-of-the-new-search)). All access goes through Entity Framework Core. The app's own role reads and changes rows, and cannot make, change or delete a table. A separate command does that, once before each release ([decision 0008](decisions/0008-tables-in-a-separate-step.md)).

## Before a release

**Once for each database, before the first `migrate` that has the tables of the new search (#669):** add the `vector` extension, in the schema that holds the tables.

```text
CREATE EXTENSION IF NOT EXISTS vector SCHEMA public;
```

An ordinary role may not do this, also when it owns the database: `migrate` then ends with 1 and `permission denied to create extension "vector"`, and changes nothing. On Neon, use a role made in Neon's console, which [may add extensions](https://neon.com/docs/manage/roles). Neon [lists pgvector 0.8.7](https://neon.com/docs/extensions/pg-extensions), seen on 1 January 2027, and our tests use 1.0.0. We have not run it on Neon yet.

1. Run the command with the role that owns the tables. It is the same program and image as the API:

   ```sh
   dotnet Kerbscope.Api.dll migrate
   ```

   In a container, the image's entry point is already `dotnet Kerbscope.Api.dll`, so the container's command is `migrate`. It reads `ConnectionStrings__kerbscope` from the environment or from a file in `/run/secrets`, as the server does. It starts no web server. It applies the migrations that are missing, prints each one, and keeps every row. It is safe to run again or twice at once, and it needs one connection. A second run waits for the first, for up to 5 minutes. If the first has not ended then, the second changes nothing, ends with 1, and says "Another run of migrate did not end in time": run it again after the first. A limit of the database on how long a statement or a lock may wait (`statement_timeout`, `lock_timeout`) can end the wait sooner, with the same message. The migrations that are missing are applied together: if one fails, none is kept. Then it checks that no migration is pending, and that every column has its type and may be empty only where the app allows it, and that every table has its keys: it ends with 0 if so, and with 1 and a reason if not. It runs as the owner, so it cannot check the app role's rights. The server does that when it starts.

2. After the first run, and after a release that adds a table, give the app's role its rights (below).
3. Start the app with its own role.

On the live site, `tools/release.sh` does step 1 in every release, before it replaces anything ([The live website](architecture/PRODUCTION.md#a-release)).

A live server stops at its start when the role or password is refused, the database does not exist, the role may not use the schema, a migration is not applied, or a column, a key or a right is missing, or a column has another type, may be empty where the app needs a value, or needs a value where the app may leave it empty. The message names what is wrong. A database that is newer than the app is fine, so an older app can start during a release. When the database has a later migration than the app knows, the app does not compare types or empty values, so a release may widen a type. `migrate` says so in its last line. It still stops when a table, a column, a key or a right is missing.

A server that cannot reach the database at its start still starts, and writes an error to its log. Car checks need no database, but the recall card says that it cannot check until the server has read the recall file once (#698). It asks again every 5 minutes. No paid AI call is made when the day's total cannot be read.

## The app's role

Run this as the role that owns the tables, after the first `migrate`. Put real names in place of `<database>`, `<app_role>` and `<app_password>`, and keep the password out of this repository. If the tables are not in the `public` schema, change that name too.

```sql
CREATE ROLE <app_role> LOGIN PASSWORD '<app_password>';
GRANT CONNECT ON DATABASE <database> TO <app_role>;
GRANT USAGE ON SCHEMA public TO <app_role>;
GRANT SELECT ON public."__EFMigrationsHistory" TO <app_role>;
GRANT SELECT, INSERT, UPDATE ON public.ai_spend_days TO <app_role>;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.answer_ratings, public.answer_rating_days TO <app_role>;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vehicle_case_files TO <app_role>;
GRANT SELECT, INSERT, DELETE ON public.vehicle_case_runs TO <app_role>;
GRANT SELECT ON public.rag_sources, public.rag_chunks, public.rag_recall_chunks, public.recall_files TO <app_role>;
```

On Neon, make this role with SQL as above. A role made in Neon's console or API gets the `neon_superuser` rights, which are far more than these ([Neon: manage roles](https://neon.com/docs/manage/roles)).

**A database that already runs needs two rights more,** the first before the release that brings deleting (#565), and the second before the release that deletes one conversation (#587). Run this as the role that owns the tables, and only then release. A server without a right stops at its start and names it. The earlier release works with both too.

```sql
GRANT DELETE ON public.vehicle_case_files TO <app_role>;
GRANT DELETE ON public.vehicle_case_runs TO <app_role>;
```

**For the tables of the new search,** a database that already runs needs one line more, after the `migrate` that makes them and before the new server starts:

```sql
GRANT SELECT ON public.rag_sources, public.rag_chunks, public.rag_recall_chunks TO <app_role>;
```

**For the recall card (#698),** one line more for each login, after the `migrate` that makes the table and before the new server starts:

```sql
GRANT SELECT ON public.recall_files TO <app_role>;
GRANT SELECT, INSERT, UPDATE ON public.recall_files TO <ingestion_role>;
```

The ratings report (`make ratings`) reads `answer_ratings`, so it works with this role.

## The tables of the new search

They come with step 4 of [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). Only the ingestion job writes them. The search by meaning (#671) reads `rag_sources` and `rag_chunks` with one statement for each question, and is switched off. It reads every live passage, so there is no index to miss: PostgreSQL 17 took 0.2 ms with our 20 passages and 20 ms with 5,000, measured on a Mac on 2 January 2027. [RAG_CORPUS.md](architecture/RAG_CORPUS.md#4-postgresql-17-and-pgvector-storage-contract) lists the columns.

`recall_files` came later (#698). It has one row, DVSA's whole recall file, which the server reads into memory for the recall card. The server asks for its hash 4 times a day, and reads the 8 MB only when that is new, because a question for each car would read up to 549 KB, and keep a hosted database awake.

The app only reads, and only four of them. The [ingestion job](architecture/RAG_CORPUS.md#the-job-that-fills-the-tables) (#670) gets a login of its own, which reaches none of the other tables. This is done once on the server, before [that job runs](architecture/PRODUCTION.md#the-job-that-fills-the-search):

```sql
CREATE ROLE <ingestion_role> LOGIN PASSWORD '<ingestion_password>';
GRANT CONNECT ON DATABASE <database> TO <ingestion_role>;
GRANT USAGE ON SCHEMA public TO <ingestion_role>;
GRANT SELECT, INSERT, UPDATE ON public.rag_sources, public.rag_ingestion_runs, public.recall_files TO <ingestion_role>;
GRANT SELECT, INSERT ON public.rag_document_versions TO <ingestion_role>;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rag_chunks, public.rag_recall_chunks, public.rag_embedding_cache TO <ingestion_role>;
```

`KerbscopeDb` keeps one pool of connections for each connection string, with the vector types. Without it, EF Core makes a second pool that a store cannot close. A test counts the connections.

## Keeping queries fast

- Every store takes a new context from a pooled factory for each call (`KerbscopeDb`). A context is never shared between threads.
- A read uses `AsNoTracking`, asks only for the columns that it needs, and every list has a limit.
- One statement does one job. No query runs in a loop: a test counts the commands of each store call.
- Cancellation tokens are passed on. Nothing is tried again by itself, because a second try could count money or a rating twice.
- A statement that must be atomic is written as SQL and sent through the context with parameters. Decision 0008 lists the first ones. Since then, `SaveCarAsync` took the place of `UpsertAuditSnapshotAsync`, as an upsert that keeps a saved car when asked, `SaveConversationAsync` took the place of `AppendAgentRunAsync` and saves a whole list with one statement, both count what the person has in that same statement, each write of saved records takes the person's lock before its statement, and `MigrateAsync` takes a PostgreSQL advisory lock for its whole run, because EF Core's own lock ends after each migration.
- A new query gets its plan read with `EXPLAIN` on enough rows. An index comes by a migration, when the plan shows the need.

### What a saved car keeps

A car is saved only when a signed-in person asks, with `POST /v1/cases/save-car` (#559). A check or a question saves nothing. A row of `vehicle_case_files` then holds the number plate, make, model, the MOT's last day and the UK day of the check, the colour, the body shape (`body_archetype`), our short answer, and where the records came from. The records of DVLA and DVSA are not written. The columns `latest_vehicle_json` and `latest_verification_json` are no longer read, and a save empties them for its row: they stay until a later release, because the last one still writes them.

Everything comes from the server's own check, except our short answer (#584). Its rules are in `frontend/src/lib/vehicles/buyerAnswer.ts`, so our web server works it out and sends a code: `{ "code": "items", "count": 2 }`. The API takes only the codes in `ShortAnswer.cs`, and a count of 1 to 999 only with `items`. Anything else answers 400. A test compares the codes with the rules in that file. The columns `short_answer` and `short_answer_count` hold the code and the count, never the words. A new save without an answer empties them, because the old answer was about the old check.

A save while DVSA does not answer leaves a car that was saved with DVSA as it was, with its short answer, and replaces one that was saved without it. A save that fails or takes more than 5 seconds answers 503.

### What a saved conversation keeps

A conversation is saved only when a signed-in person asks, with `POST /v1/cases/save-conversation` (#563). A question saves nothing by itself. A row of `vehicle_case_runs` holds one question, the words that the person saw as its answer, which specialist answered and why, and any draft letter, with the time of the question. The recall card is saved as the note "Safety recalls", and a reply that only asks for details is not saved. A question with no car is saved under `GENERAL`.

The server saves only its own words. Each result that may be saved carries a `saveSeal`: the fields to keep and an HMAC-SHA256 over them. The key is made when the server starts and is only in its memory, so a seal ends after 24 hours, or sooner when the server restarts. With more than one server at a time, they will need one shared key.

Each call names the conversation with `conversationId`, a UUID that the browser makes once for each conversation. It is kept with each run, and it is only ever read together with the person, so the same id from two people is two conversations. A row from before #584 has no conversation, and counts as none.

A call takes 1 to 10 answers and at most 64 KB. Answers have no fixed length, so long ones reach 64 KB before there are 10, and a call that is too large answers 413 and saves nothing. One wrong or old seal saves none of them, and the call answers 409 with the code `answers-refused`. Saving the same answer again changes nothing, also under another `conversationId`. A seal names no person, so the id of a saved run is made from the answer's id and the person's: another person gets a copy of their own. A save that fails or takes more than 5 seconds answers 503. The car's row takes the time of the save, so it is at the top of the list, and each run keeps the time of its question.

### Listing, opening and deleting

A signed-in person reads and deletes their own records, and nobody else's (#565). `GET /v1/cases/list` gives the cars with our short result, the newest first, and how many answers with no car are saved. A car with only a saved conversation is in the list too, with no day of a check. The list holds every saved car, and the newest 200 of the cars with no day of a check: one for each conversation. One conversation can be about several cars, so there can be more. Then the oldest of those are left out, never a saved car, and `hasMore` is true. They show when a newer one is deleted, and `open-car` and `delete-car` work for them all the time. `POST /v1/cases/open-car` gives one car with its newest 200 answers, and `GET /v1/cases/no-car` the newest 200 with no car. Both also give how many answers are saved in all (`savedAnswers`) and whether older ones are left out (`hasMore`), and each answer says its `conversationId`, which is `null` in one from before #584. No cache may keep what these three calls reply (`Cache-Control: no-store`). `POST /v1/cases/delete-car` with a plate, `delete-conversation` with a `conversationId`, and `delete-no-car` and `delete-all` with `{}`, delete, and answer 204 also when there was nothing to delete. Deleting a conversation takes its answers under every car. A car of that conversation that then has no answer and was never saved goes in the same step. A saved car stays, also one from before #562, which has no day of a check (#587). A number plate comes only in a body. A call that fails or takes more than 5 seconds answers 503.

Every save and delete first takes a PostgreSQL advisory lock for that person, and holds it to the end of its transaction. So they take turns, and the later one wins. The lock is named by two numbers, and the lock of `migrate` by one, which PostgreSQL keeps apart.

### The most that one person keeps

| What | Most | Reply past it |
| --- | --- | --- |
| Saved cars | 50 | 409, `too-many-cars` |
| Conversations | 200 | 409, `too-many-conversations` |
| Answers in one conversation | 100, which is ten full calls | 409, `conversation-full` |

The owner chose the first two (#584). The third is ours, because without it one conversation could hold any number of answers. They are the settings `SavedLimits__Cars`, `SavedLimits__Conversations` and `SavedLimits__AnswersInAConversation`, each from 1 to 1,000. A lower one deletes nothing and hides no saved car.

- The reply is `{ "error": "<words for the person>", "code": "<one of the above>" }`, and nothing is written.
- A car that is saved already can always be saved again. A car with only a conversation is not a saved car: it does not count, and saving it takes one of the 50 places.
- Only answers that are new count, so a save that adds nothing is never refused.
- A conversation counts until its last answer is deleted. Answers are deleted with their conversation, with their car, or with all the answers that have no car.
- The save counts in its own statement, after it has the person's lock, so two saves at the same moment cannot pass a limit. The index `ix_vehicle_case_runs_owner_conversation` answers the count of conversations. The count of cars uses the primary key.

### Limits and indexes

- A saved car gives its newest 200 runs. The older ones are kept. The list of saved cars counts them all, so a count above 200 means that there are more runs than the car shows. Nothing else in the answer says so.
- The daily cleanup of old ratings reads all of `answer_ratings`, because `rated_on` has no index. It took 6 ms with 180,000 rows in a review's measurement. If the table grows, an index on `answer_ratings (rated_on)` is the first one to add.

## On a developer's computer

Nothing extra. In `Development` and `Testing` (`make dev-aspire`, `docker compose up`, the container test), the server applies the migrations itself when it starts, so use a role that owns the tables.

The database tests are skipped unless `KERBSCOPE_TEST_DATABASE` names a PostgreSQL database with pgvector and a user who can make schemas, roles and extensions. They put the extension in a schema of its own (`TestDatabase.cs`), so give them a database that nothing else uses. On GitHub they never skip.

## Changing a table

1. Change the model in `backend/src/Kerbscope.Infrastructure/Persistence/KerbscopeDbContext.cs`.
2. Make the migration, and do not change what the tool writes. A test fails if the model changed and no migration was added.

   ```sh
   dotnet tool restore
   dotnet ef migrations add <Name> --project backend/src/Kerbscope.Infrastructure --output-dir Persistence/Migrations
   ```

3. Change the rights in `DatabaseSchema.cs` and on this page if they change.
4. The last release must still work with the changed tables while the new one starts. So add first, and remove only in a later release.

The first migration is the one written by hand: it takes over tables that were made before there were migrations.
