using Kerbscope.Infrastructure.Persistence;
using Npgsql;

namespace Kerbscope.Api;

/// <summary>Makes the tables in a step of their own, and checks them when the server starts (#256).</summary>
public static class DatabaseStep
{
    private const string Command = "dotnet Kerbscope.Api.dll migrate";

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
                await DatabaseSchema.MigrateAsync(connectionString);
                Console.WriteLine("Kerbscope's tables are ready.");
                return 0;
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

    /// <summary>
    /// A live server with a missing or old table stops here. In our own testing the server makes the tables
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

            problems = await DatabaseSchema.FindProblemsAsync(connectionString);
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
