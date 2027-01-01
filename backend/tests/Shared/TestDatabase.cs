using Npgsql;

namespace Kerbscope;

/// <summary>A connection to a schema of a test's own, in the database that KERBSCOPE_TEST_DATABASE names.</summary>
internal static class TestDatabase
{
    /// <summary>
    /// Holds the "vector" extension and nothing else. An extension belongs to the whole database, so a test's own schema would
    /// take it away from the others when it is dropped. With "public" on the path, a missing table would be found there.
    /// </summary>
    private const string Extensions = "kerbscope_test_extensions";

    private static readonly Lazy<string> Ready = new(AddVector);

    public static NpgsqlConnectionStringBuilder In(string schema) => new(Ready.Value) { SearchPath = $"{schema},{Extensions}" };

    private static string AddVector()
    {
        var database = Environment.GetEnvironmentVariable("KERBSCOPE_TEST_DATABASE")!;
        using var connection = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(database) { Pooling = false }.ConnectionString);
        connection.Open();
        // Another test program may be doing the same, so they take turns. The lock ends with the connection.
        using var add = new NpgsqlCommand(
            $"""
            SELECT pg_advisory_lock(hashtextextended('kerbscope tests', 0));
            CREATE SCHEMA IF NOT EXISTS {Extensions};
            GRANT USAGE ON SCHEMA {Extensions} TO PUBLIC;
            CREATE EXTENSION IF NOT EXISTS vector SCHEMA {Extensions};
            """, connection);
        add.ExecuteNonQuery();
        using var where = new NpgsqlCommand(
            "SELECT n.nspname::text FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'vector'", connection);
        return where.ExecuteScalar() as string == Extensions
            ? database
            : throw new InvalidOperationException(
                "The test database has the extension \"vector\" in another schema. Give the tests a database of their own.");
    }
}
