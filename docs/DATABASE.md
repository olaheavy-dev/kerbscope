# The database

Kerbscope keeps four things in PostgreSQL: the day's AI cost, the answer ratings, the ratings counted each day, and saved car checks. The app's own role reads and changes rows. It cannot make, change or delete a table. A separate command does that, once before each release ([decision 0008](decisions/0008-tables-in-a-separate-step.md)).

## Before a release

1. Run the command with the role that owns the tables. It is the same program and image as the API:

   ```sh
   dotnet Kerbscope.Api.dll migrate
   ```

   In a container, the image's entry point is already `dotnet Kerbscope.Api.dll`, so the container's command is `migrate`. It reads `ConnectionStrings__kerbscope` from the environment or from a file in `/run/secrets`, as the server does. It starts no web server. It ends with 0 when the tables are ready, and with 1 and a reason when they are not. It keeps every row, and it is safe to run again or twice at once.

2. After the first run, and after a release that adds a table, give the app's role its rights (below).
3. Start the app with its own role. A live server with a missing table, a missing column or a missing right stops, and the message names what is missing.

A server that cannot reach the database at its start still starts, and writes an error to its log. Car checks need no database, and no paid AI call is made when the day's total cannot be read.

## The app's role

Run this as the role that owns the tables, after the first `migrate`. Put real names in place of `<database>`, `<app_role>` and `<app_password>`, and keep the password out of this repository. If the tables are not in the `public` schema, change that name too.

```sql
CREATE ROLE <app_role> LOGIN PASSWORD '<app_password>';
GRANT CONNECT ON DATABASE <database> TO <app_role>;
GRANT USAGE ON SCHEMA public TO <app_role>;
GRANT SELECT, INSERT, UPDATE ON public.ai_spend_days TO <app_role>;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.answer_ratings, public.answer_rating_days TO <app_role>;
GRANT SELECT, INSERT, UPDATE ON public.vehicle_case_files TO <app_role>;
GRANT SELECT, INSERT ON public.vehicle_case_runs TO <app_role>;
```

On Neon, make this role with SQL as above. A role made in Neon's console or API gets the `neon_superuser` rights, which are far more than these ([Neon: manage roles](https://neon.com/docs/manage/roles)).

The ratings report (`make ratings`) reads `answer_ratings`, so it works with this role.

## On a developer's computer

Nothing extra. In `Development` and `Testing` (`make dev-aspire`, `docker compose up`, the container test), the server makes the tables itself when it starts, so use a role that owns them.

The database tests are skipped unless `KERBSCOPE_TEST_DATABASE` names a PostgreSQL database with a user who can make schemas and roles.

## Changing a table

All the SQL is in `backend/src/Kerbscope.Infrastructure/Persistence/DatabaseSchema.cs`. Write a change so that it is safe to run again, such as `ADD COLUMN IF NOT EXISTS`, add the column to the list that the app checks at its start, and change the rights here if they change. The last release must still work with the changed table while the new one starts.

The `rag_chunks` table in `PgVectorSchemaSql.cs` is not made: nothing uses it yet.
