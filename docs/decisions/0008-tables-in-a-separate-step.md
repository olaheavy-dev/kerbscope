# 0008. Make the tables in a separate step, with plain SQL

Status: Proposed

The owner chose Entity Framework Core on 29 December 2026, so this record is rewritten with that work. Until then it describes the code as it is.

## Context

Each PostgreSQL store made its tables when it was first used, so the app's database role needed the right to make tables. Infra asks for a role that only reads and changes rows ([#256](https://github.com/olaheavy-dev/kerbscope/issues/256), item 11). The stores send their own SQL with Npgsql. The project has no Entity Framework Core.

## Decision

- One command of the API program makes the tables before a release: `Kerbscope.Api migrate`. It runs one script of SQL that is safe to run again, in one transaction, after `pg_advisory_xact_lock`, so two runs take turns.
- A live server only checks its tables and rights when it starts, and stops if something is missing. In `Development` and `Testing` it also runs the script.
- The rights of the app's role are in [docs/DATABASE.md](../DATABASE.md). A test makes a role from that page and runs every store with it.

## Consequences

- A release has one more step, with a second database login that owns the tables.
- A change to a table is written by hand, so that it is safe to run again. Nothing records which changes have run.
- A change that cannot be written that way, such as moving data between columns, needs migrations and a new record.

## Alternatives considered

- Entity Framework Core migrations or a migration bundle, which Microsoft's page recommends for automated releases: a new package, a model for tables that no code reads through Entity Framework, and a first migration that must accept the databases in use.
- A `.sql` file that a person runs with `psql`: infra's release would need another tool and image, and the script could differ from the code.

## Sources

- Microsoft, "Applying Migrations" (a separate identity for schema changes, and one job that runs them): https://learn.microsoft.com/ef/core/managing-schemas/migrations/applying
- PostgreSQL, explicit locking, advisory locks: https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS
