using System.Reflection;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

namespace Kerbscope.Infrastructure.Persistence;

/// <summary>
/// "Kerbscope.Api migrate" applies the EF Core migrations once before a release, as the database's owner, so the
/// app's own role only needs to read and change rows. A live server only checks them (#256, docs/DATABASE.md).
/// </summary>
public static class DatabaseSchema
{
    private const string History = "__EFMigrationsHistory";

    // What each store needs for its statements. docs/DATABASE.md grants the same.
    private static readonly (string Table, string[] Rights)[] TableRights =
    [
        (History, ["SELECT"]),
        ("ai_spend_days", ["SELECT", "INSERT", "UPDATE"]),
        ("answer_ratings", ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("answer_rating_days", ["SELECT", "INSERT", "UPDATE", "DELETE"]),
        ("vehicle_case_files", ["SELECT", "INSERT", "UPDATE"]),
        ("vehicle_case_runs", ["SELECT", "INSERT"])
    ];

    /// <summary>
    /// Applies what is missing, and keeps every row. Safe to run again, and by two at once: EF Core locks its
    /// history table. <paramref name="say"/> gets a line for each migration that it applies.
    /// </summary>
    public static async Task MigrateAsync(
        string connectionString, Action<string>? say = null, CancellationToken ct = default)
    {
        await using var db = new KerbscopeDbContext(KerbscopeDb.Options(
            connectionString,
            options => options.LogTo(
                (id, _) => id == RelationalEventId.MigrationApplying,
                data => say?.Invoke($"Applying {((MigrationEventData)data).Migration.GetType().GetCustomAttribute<MigrationAttribute>()!.Id}."))));
        // Opened here first, because MigrateAsync would make a database that does not exist, such as a mistyped name.
        await db.Database.OpenConnectionAsync(ct);
        await db.Database.MigrateAsync(ct);
    }

    /// <summary>What stops the stores from working with this connection. Empty when they are ready.</summary>
    public static async Task<IReadOnlyList<string>> FindProblemsAsync(string connectionString, CancellationToken ct = default)
    {
        await using var db = new KerbscopeDbContext(KerbscopeDb.Options(connectionString));
        await db.Database.OpenConnectionAsync(ct);

        var wanted = Wanted(db.Model).ToList();
        var tables = wanted.Select(item => item.Table).ToArray();
        var names = wanted.Select(item => item.Name).ToArray();
        var isRight = wanted.Select(item => item.IsRight).ToArray();
        // One query for every column and right. A table that is not there has no oid.
        var missing = await db.Database.SqlQuery<Missing>(
                $"""
                SELECT w.table_name AS "Table", w.wanted AS "Name", w.is_right AS "IsRight",
                    to_regclass(quote_ident(w.table_name)) IS NULL AS "NoTable"
                FROM unnest({tables}, {names}, {isRight}) WITH ORDINALITY AS w(table_name, wanted, is_right, place)
                WHERE CASE
                    WHEN to_regclass(quote_ident(w.table_name)) IS NULL THEN true
                    WHEN w.is_right THEN NOT has_table_privilege(to_regclass(quote_ident(w.table_name)), w.wanted)
                    ELSE NOT EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid = to_regclass(quote_ident(w.table_name))
                        AND a.attname = w.wanted AND NOT a.attisdropped)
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
                return [.. hidden.Select(schema => $"this database role may not use the schema {schema}")];
            }
        }

        problems.AddRange(missing.Where(item => item.NoTable).Select(item => $"the table {item.Table} is missing").Distinct());
        problems.AddRange(missing.Where(item => !item.NoTable).Select(item => item.IsRight
            ? $"this database role may not {item.Name} {item.Table}"
            : $"the column {item.Table}.{item.Name} is missing"));

        // Reading the history needs the history. A newer database than this program is fine.
        if (!missing.Any(item => item.Table == History))
        {
            problems.AddRange((await db.Database.GetPendingMigrationsAsync(ct))
                .Select(migration => $"the migration {migration} is not applied"));
        }

        return problems;
    }

    /// <summary>Every column of the model, and every right in the list above.</summary>
    private static IEnumerable<(string Table, string Name, bool IsRight)> Wanted(IModel model)
    {
        foreach (var entity in model.GetEntityTypes())
        {
            var table = StoreObjectIdentifier.Table(entity.GetTableName()!, entity.GetSchema());
            foreach (var property in entity.GetProperties())
            {
                yield return (table.Name, property.GetColumnName(table)!, false);
            }
        }

        foreach (var (table, rights) in TableRights)
        {
            foreach (var right in rights)
            {
                yield return (table, right, true);
            }
        }
    }

    private sealed record Missing(string Table, string Name, bool IsRight, bool NoTable);
}
