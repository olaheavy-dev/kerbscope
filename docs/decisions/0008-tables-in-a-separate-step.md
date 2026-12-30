# 0008. Make the tables with EF Core migrations, in a separate step

Status: Accepted

## Context

Each PostgreSQL store made its tables when it was first used, so the app's database role needed the right to make tables. Infra asks for a role that only reads and changes rows ([#256](https://github.com/olaheavy-dev/kerbscope/issues/256), item 11). [Record 0003](0003-use-dotnet-11-backend.md) chose EF Core 11, but the code had never used it.

## Decision

The owner chose these on 29 December 2026:

- "Entity Framework Core now", over "Plain SQL now (Recommended)". This builds on 0003 and does not replace it.
- "We need performant queries and Ef core usages at all times".
- "If the queries are needed keep them".

How it is done, as approved in the [plan](../superpowers/plans/2026-12-28-batch-2-safe-online.md):

- `Kerbscope.Api migrate` applies the migrations before a release. A live server only checks them, its columns and its rights. `Development` and `Testing` apply them at the start.
- The first migration's `Up` is written by hand, with `CREATE ... IF NOT EXISTS`, so that it takes over tables that are already there. Its `Down` refuses. Later migrations come from the tool, unchanged.
- Every store goes through one context, `KerbscopeDbContext`. Plain reads, updates and deletes are LINQ, `ExecuteUpdateAsync` and `ExecuteDeleteAsync`.
- A test fails if source code reaches the database another way. The exceptions are the file that sets up the context, and `PgVectorSchemaSql`, which nothing runs.

### Statements that stay as SQL

"If the queries are needed keep them." Each is sent through EF Core, with parameters, on the context's own connection and transaction.

| Statement | Why LINQ cannot say it |
| --- | --- |
| Set money aside (`TryHoldAsync`) | One upsert that checks the limit on the newest total, with a timeout for its lock |
| Settle the cost (`SettleAsync`) | One upsert that returns the new totals |
| Lock the ratings' day (`TrySaveAsync`) | An upsert that locks the row, with a timeout for its lock |
| Insert a rating (`TrySaveAsync`) | An insert that replaces on the same id, which one id on two days needs |
| Save a car (`SaveCarAsync`) | An upsert that keeps a saved car when asked |
| Make the case of a run (`AppendAgentRunAsync`) | An upsert |
| Save a run (`AppendAgentRunAsync`) | An insert that keeps the first one |
| Wait for another run of `migrate` (`MigrateAsync`) | A PostgreSQL advisory lock. EF Core's own lock ends after each migration |
| Check columns, rights and the schema at the start | PostgreSQL's catalogue is not in the model |
| The first migration | It takes over tables that exist |

EF Core 11 has no upsert in LINQ: `SaveChanges` would have to read first and then write, which two servers can do at once.

## Consequences

- A release has one more step, with a second database login that owns the tables.
- A change to a table is a migration, and must leave the last release working.
- The API's image holds EF Core, so it is larger and uses more memory than before.

## Alternatives considered

- Plain SQL, run by the same command: no new package, but nothing records which changes have run.
- A migration bundle: a second file to build and ship, and it cannot check columns or rights.
- `EnableRetryOnFailure`: a statement that counts money or ratings could run twice.

## Sources

- Microsoft, "Applying Migrations": https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying
- Microsoft, "Managing Migrations": https://learn.microsoft.com/ef/core/managing-schemas/migrations/managing
- Microsoft, "SQL Queries": https://learn.microsoft.com/ef/core/querying/sql-queries
