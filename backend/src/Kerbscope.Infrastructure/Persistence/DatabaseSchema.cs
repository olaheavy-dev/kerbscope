using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// "Kerbscope.Api migrate" applies the EF Core migrations once before a release, as the database's owner, so the
/// app's own role only needs to read and change rows. A live server only checks them (#256, docs/DATABASE.md).
/// </summary>
public static class DatabaseSchema
{
    private const string History = "__EFMigrationsHistory";

    /// <summary>How long a run waits for another run to end.</summary>
    private static readonly TimeSpan LongestMigrateWait = TimeSpan.FromMinutes(5);

    // What each store needs for its statements. docs/DATABASE.md grants the same.
    private static readonly (string Table, string[] Rights)[] TableRights =
    [
        (History, ["SELECT"]),
        ("ai_spend_days", ["SELECT", "INSERT", "UPDATE"]),
        ("answer_ratings", ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("answer_rating_days", ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("vehicle_case_files", ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("vehicle_case_runs", ["SELECT", "INSERT", "DELETE"]),
        // The search reads these from step 6 of #653. The ingestion job writes them, and the other RAG tables, with a login of its own.
        ("rag_sources", ["SELECT"]),
        ("rag_chunks", ["SELECT"]),
        ("rag_recall_chunks", ["SELECT"]),
        // The recall card reads this (#698).
        ("recall_files", ["SELECT"])
    ];

    /// <summary>
    /// Applies what is missing, and keeps every row. Safe to run again, and by two at once: the second waits up
    /// to <paramref name="longestWait"/>, 5 minutes if not given. It needs one connection.
    /// <paramref name="say"/> gets a line for each migration that it applies.
    /// </summary>
    public static async Task MigrateAsync(
        string connectionString, Action<string>? say = null, TimeSpan? longestWait = null, CancellationToken ct = default)
    {
        await using var db = new KerbscopeDbContext(KerbscopeDb.Options(
            connectionString,
            options => options
                .LogTo(
                    (id, _) => id == RelationalEventId.MigrationApplying,
                    data => say?.Invoke($"Applying {((MigrationEventData)data).Migration.GetType().GetCustomAttribute<MigrationAttribute>()!.Id}."))
                // EF Core warns that a transaction of ours stops its own lock. Ours takes its place, below.
                .ConfigureWarnings(warnings => warnings.Ignore(RelationalEventId.MigrationsUserTransactionWarning))));
        // Opened here first, because MigrateAsync would make a database that does not exist, such as a mistyped name.
        await db.Database.OpenConnectionAsync(ct);

        // EF Core's own lock is let go after each migration, so a second run could then apply the next one again.
        // One transaction holds our lock and every migration. It needs no second connection, works behind a
        // connection pooler, and lets go by itself if the program dies. So all the migrations are applied, or none.
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var usualTimeout = db.Database.GetCommandTimeout();
        db.Database.SetCommandTimeout(longestWait ?? LongestMigrateWait);
        try
        {
            await db.Database.ExecuteSqlAsync(
                $"SELECT pg_advisory_xact_lock(hashtextextended('kerbscope migrate ' || current_schema(), 0))", ct);
        }
        catch (Exception error) when (IsTimeout(error))
        {
            throw new NpgsqlException(
                "Another run of migrate did not end in time. Nothing was changed. Run the command again when the other one has ended.",
                error);
        }

        db.Database.SetCommandTimeout(usualTimeout);
        await db.Database.MigrateAsync(ct);
        await transaction.CommitAsync(ct);
    }

    // The wait ends here (TimeoutException), or the database ends it first with its own limit on a statement or a lock.
    private static bool IsTimeout(Exception? error) =>
        error is not null &&
        (error is TimeoutException or PostgresException { SqlState: PostgresErrorCodes.QueryCanceled or PostgresErrorCodes.LockNotAvailable }
            || IsTimeout(error.InnerException));

    /// <summary>
    /// What stops the stores from working with this connection: empty when they are ready. When the database is
    /// newer than this program, types and empty values are not compared.
    /// </summary>
    public static async Task<(IReadOnlyList<string> Problems, bool IsNewer)> FindProblemsAsync(string connectionString, CancellationToken ct = default)
    {
        await using var db = new KerbscopeDbContext(KerbscopeDb.Options(connectionString));
        await db.Database.OpenConnectionAsync(ct);

        var wanted = Wanted(db.Model).ToList();
        var tables = wanted.Select(item => item.Table).ToArray();
        var kinds = wanted.Select(item => item.Kind).ToArray();
        var names = wanted.Select(item => item.Name).ToArray();
        var details = wanted.Select(item => item.Detail).ToArray();
        // One query for every column, type, empty value, key and right. A table that is not there has no oid.
        // A key is named by its columns in order of name, so their order in the database does not matter.
        var missing = await db.Database.SqlQuery<Missing>(
                $"""
                SELECT w.table_name AS "Table", w.kind AS "Kind", w.wanted AS "Name", w.detail AS "Detail",
                    (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
                        WHERE a.attrelid = t.oid AND a.attname = w.wanted AND NOT a.attisdropped) AS "Found",
                    t.oid IS NULL AS "NoTable"
                FROM unnest({tables}, {kinds}, {names}, {details}) WITH ORDINALITY AS w(table_name, kind, wanted, detail, place)
                CROSS JOIN LATERAL (SELECT to_regclass(quote_ident(w.table_name))::oid AS oid) AS t
                WHERE CASE
                    WHEN t.oid IS NULL THEN true
                    WHEN w.kind = 'right' THEN NOT has_table_privilege(t.oid, w.wanted)
                    WHEN w.kind = 'column' THEN NOT EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid = t.oid
                        AND a.attname = w.wanted AND NOT a.attisdropped AND format_type(a.atttypid, a.atttypmod) = w.detail)
                    WHEN w.kind = 'empty' THEN EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid = t.oid
                        AND a.attname = w.wanted AND NOT a.attisdropped AND a.attnotnull = (w.detail = 'yes'))
                    ELSE NOT EXISTS (SELECT FROM pg_constraint k WHERE k.conrelid = t.oid
                        AND k.contype = CASE w.kind WHEN 'primary key' THEN 'p'::"char" ELSE 'f'::"char" END
                        AND (w.kind = 'primary key' OR k.confrelid = to_regclass(quote_ident(w.detail)))
                        AND (SELECT string_agg(a.attname::text, ', ' ORDER BY a.attname::text COLLATE "C")
                            FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = ANY(k.conkey)) = w.wanted)
                END
                ORDER BY w.place
                """)
            .ToListAsync(ct);

        var problems = new List<string>();
        if (missing.Any(item => item.NoTable))
        {
            // A table in a schema that the role may not use looks as if it were not there.
            var hidden = await db.Database.SqlQuery<string>(
                    $"""
                    SELECT DISTINCT n.nspname::text AS "Value"
                    FROM pg_class c
                    JOIN pg_namespace n ON n.oid = c.relnamespace
                    JOIN unnest(string_to_array(current_setting('search_path'), ',')) AS path(entry)
                        ON n.nspname = replace(trim(both '"' FROM trim(path.entry)), '$user', current_user)
                    WHERE c.relname = ANY({(object)tables}) AND NOT has_schema_privilege(n.oid, 'USAGE')
                    """)
                .ToListAsync(ct);
            if (hidden.Count > 0)
            {
                return ([.. hidden.Select(schema => $"this database role may not use the schema {schema}")], false);
            }
        }

        // Reading the history needs the history.
        List<string> pending = [];
        var isNewer = false;
        if (!missing.Any(item => item.Table == History))
        {
            var known = db.Database.GetMigrations().ToList();
            var applied = (await db.Database.GetAppliedMigrationsAsync(ct)).ToList();
            pending = [.. known.Except(applied)];
            // A later release may have widened a type or let a column be empty. A column that is gone is still named.
            isNewer = applied.Any(migration => string.CompareOrdinal(migration, known.Max(StringComparer.Ordinal)) > 0);
            if (isNewer)
            {
                missing.RemoveAll(item => !item.NoTable && (item.Kind == "empty" || (item.Kind == "column" && item.Found is not null)));
            }
        }

        problems.AddRange(missing.Where(item => item.NoTable).Select(item => $"the table {item.Table} is missing").Distinct());
        problems.AddRange(missing.Where(item => !item.NoTable).Select(item => item.Kind switch
        {
            "right" => $"this database role may not {item.Name} {item.Table}",
            "primary key" => $"the table {item.Table} has no primary key on {item.Name}",
            "foreign key" => $"the table {item.Table} has no foreign key on {item.Name} to {item.Detail}",
            "empty" when item.Detail == "yes" => $"the column {item.Table}.{item.Name} needs a value, but the app may leave it empty",
            "empty" => $"the column {item.Table}.{item.Name} may be empty, but the app needs a value",
            _ when item.Found is null => $"the column {item.Table}.{item.Name} is missing",
            _ => $"the column {item.Table}.{item.Name} is {item.Found}, not {item.Detail}"
        }));

        problems.AddRange(pending.Select(migration => $"the migration {migration} is not applied"));
        return (problems, isNewer);
    }

    /// <summary>
    /// Every column of the model with its type and if it may be empty, every primary and foreign key, and
    /// every right in the list above.
    /// </summary>
    private static IEnumerable<(string Table, string Kind, string Name, string Detail)> Wanted(IModel model)
    {
        foreach (var entity in model.GetEntityTypes())
        {
            var table = StoreObjectIdentifier.Table(entity.GetTableName()!, entity.GetSchema());
            string Columns(IEnumerable<IProperty> properties) =>
                string.Join(", ", properties.Select(property => property.GetColumnName(table)!).Order(StringComparer.Ordinal));

            foreach (var property in entity.GetProperties())
            {
                yield return (table.Name, "column", property.GetColumnName(table)!, property.GetColumnType(table));
                yield return (table.Name, "empty", property.GetColumnName(table)!, property.IsColumnNullable(table) ? "yes" : "no");
            }

            yield return (table.Name, "primary key", Columns(entity.FindPrimaryKey()!.Properties), string.Empty);
            foreach (var key in entity.GetForeignKeys())
            {
                yield return (table.Name, "foreign key", Columns(key.Properties), key.PrincipalEntityType.GetTableName()!);
            }
        }

        foreach (var (table, rights) in TableRights)
        {
            foreach (var right in rights)
            {
                yield return (table, "right", right, string.Empty);
            }
        }
    }

    private sealed record Missing(string Table, string Kind, string Name, string Detail, string? Found, bool NoTable);
}
