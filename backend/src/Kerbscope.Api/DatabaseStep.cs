using Kerbscope.Infrastructure.Persistence;
using Npgsql;

namespace Kerbscope.Api;

/// <summary>Makes the tables in a step of their own, and checks them when the server starts (#256).</summary>
public static class DatabaseStep
{
    private const string Command = "dotnet Kerbscope.Api.dll migrate";

    /// <summary>
    /// A mistyped command must not start a web server, which would leave a release waiting for ever. Settings
    /// still come as "--name value" or "name=value", as ASP.NET reads them.
    /// </summary>
    public static bool HasUnknownArgument(string[] args)
    {
        if (args is ["migrate"] || IngestStep.Read(args) is not null)
        {
            return false;
        }

        for (var i = 0; i < args.Length; i++)
        {
            if (args[i].TrimStart('-', '/').ToLowerInvariant() is "migrate" or "ingest")
            {
                return true;
            }

            if (args[i].Contains('='))
            {
                continue;
            }

            // A setting without "=" takes the next argument as its value.
            var isName = args[i].StartsWith('-') || args[i].StartsWith('/');
            if (!isName || ++i == args.Length)
            {
                return true;
            }
        }

        return false;
    }

    public static string? ConnectionString(IConfiguration configuration) =>
        configuration.GetConnectionString("kerbscope") ?? configuration.GetConnectionString("DefaultConnection");

    /// <summary>"Kerbscope.Api migrate": no web server starts. Gives 0 when the tables are ready, and 1 when not.</summary>
    public static async Task<int> MigrateCommandAsync(IConfiguration configuration)
    {
        var connectionString = ConnectionString(configuration);
        string problem;
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            problem = "Set ConnectionStrings__kerbscope to the database, with the role that owns its tables.";
        }
        else
        {
            try
            {
                await DatabaseSchema.MigrateAsync(connectionString, Console.WriteLine);
                // This role owns the tables, so this checks the migrations and columns. The app's rights are its own.
                var (problems, isNewer) = await DatabaseSchema.FindProblemsAsync(connectionString);
                var note = isNewer
                    ? " The database is newer than this app, so types and empty values were not compared."
                    : string.Empty;
                if (problems.Count == 0)
                {
                    Console.WriteLine($"Kerbscope's tables are ready.{note}");
                    return 0;
                }

                problem = $"The tables are not as this release needs: {string.Join(", ", problems)}.{note}";
            }
            catch (NpgsqlException error)
            {
                problem = error.Message;
            }
            // Only the type: the message of a setting that cannot be read can hold a part of the password.
            catch (Exception error)
            {
                problem = $"Check ConnectionStrings__kerbscope ({error.GetType().Name}).";
            }
        }

        await Console.Error.WriteLineAsync($"Kerbscope could not prepare the database. {problem}");
        return 1;
    }

    // 28xxx: the role or its password is refused. 3D000: there is no such database.
    private static bool IsWrongSetting(string sqlState) =>
        sqlState.StartsWith("28", StringComparison.Ordinal) || sqlState == PostgresErrorCodes.InvalidCatalogName;

    /// <summary>
    /// A live server with a missing or old table stops here. In our own testing the server applies the migrations
    /// itself, so a developer has no extra step. A database that cannot be reached does not stop the start:
    /// a car check needs none, and no paid AI call is made when the day's total cannot be read.
    /// </summary>
    public static async Task CheckAtStartAsync(string connectionString, bool isOurTesting, ILogger logger)
    {
        IReadOnlyList<string> problems;
        try
        {
            if (isOurTesting)
            {
                await DatabaseSchema.MigrateAsync(connectionString);
            }

            (problems, _) = await DatabaseSchema.FindProblemsAsync(connectionString);
        }
        // A wrong password or a database that does not exist does not mend itself.
        catch (PostgresException error) when (IsWrongSetting(error.SqlState))
        {
            throw new InvalidOperationException(
                $"Kerbscope cannot sign in to its database ({error.SqlState}). Check ConnectionStrings__kerbscope.");
        }
        catch (NpgsqlException error)
        {
            logger.LogError(
                "The database could not be checked at the start, so its tables may be missing ({ExceptionType} {SqlState}).",
                error.GetType().Name,
                error.SqlState);
            return;
        }
        // No inner error: its message can hold a part of the password.
        catch (ArgumentException)
        {
            throw new InvalidOperationException("Kerbscope cannot read ConnectionStrings__kerbscope. Check its form.");
        }

        if (problems.Count > 0)
        {
            throw new InvalidOperationException(
                $"The database is not ready: {string.Join(", ", problems)}. Before a release, run \"{Command}\" " +
                "with the role that owns the tables, and give the app's role its rights (docs/DATABASE.md).");
        }
    }
}
