using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Rag;
using Npgsql;

namespace Kerbscope.Api;

/// <summary>"Kerbscope.Api ingest" fills the tables of the new search, and ends (#670). No web server starts.</summary>
public static class IngestStep
{
    private static readonly HttpClient Downloads = new() { Timeout = TimeSpan.FromMinutes(2), MaxResponseContentBufferSize = DvsaRecallFile.MostBytes };

    /// <param name="RecallsFile">A copy that a person downloaded, because DVSA can refuse a program (#693).</param>
    public sealed record Command(bool WithRecalls, string? RecallsFile);

    /// <summary>Null when the arguments are not this command.</summary>
    public static Command? Read(string[] args) => args switch
    {
        ["ingest"] => new Command(true, null),
        ["ingest", "--only", "passages"] => new Command(false, null),
        ["ingest", "--recalls-file", { Length: > 0 } path] => new Command(true, path),
        _ => null
    };

    /// <summary>Gives 0 when every source is as it should be, and 1 when not.</summary>
    public static async Task<int> RunAsync(Command command, IConfiguration configuration, string passagesDirectory, HttpClient? toOpenAi = null)
    {
        var connectionString = DatabaseStep.ConnectionString(configuration);
        var options = configuration.GetSection(EmbeddingOptions.SectionName).Get<EmbeddingOptions>() ?? new EmbeddingOptions();
        string problem;
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            problem = "Set ConnectionStrings__kerbscope to the database, with the login of this job.";
        }
        else if (options.ApiKey.Length == 0)
        {
            problem = "Set Embeddings__ApiKey to the key of OpenAI.";
        }
        else
        {
            try
            {
                var llm = configuration.GetSection(LlmOptions.SectionName).Get<LlmOptions>() ?? new LlmOptions();
                using var embeddings = new CappedEmbeddingGenerator(
                    options.Connect(toOpenAi), AiPrice.For(EmbeddingOptions.Model), options.RunLimitPounds, llm.DollarsPerPound);
                var passages = Directory.EnumerateFiles(passagesDirectory, "*.md", SearchOption.AllDirectories)
                    .ToDictionary(path => Path.GetRelativePath(passagesDirectory, path), File.ReadAllText, StringComparer.Ordinal);
                var isDone = await new RagIngestion(connectionString, embeddings, EmbeddingOptions.Model, TimeProvider.System, Console.WriteLine)
                    .RunAsync(passages, command.WithRecalls ? ct => RecallsAsync(command.RecallsFile, ct) : null,
                        FixedQuestion.Read(passagesDirectory));
                Console.WriteLine($"The embeddings of this run cost at most £{embeddings.SpentPounds:0.0000}, before any VAT.");
                return isDone ? 0 : 1;
            }
            catch (Exception error) when (error is NpgsqlException or IngestionException)
            {
                problem = error.Message;
            }
            // Only the type: the message of a setting that cannot be read can hold a part of a key or a password.
            catch (Exception error)
            {
                problem = $"{error.GetType().Name}.";
            }
        }

        await Console.Error.WriteLineAsync($"Kerbscope could not fill the tables of the search. {problem}");
        return 1;
    }

    private static async Task<byte[]> RecallsAsync(string? path, CancellationToken ct)
    {
        if (path is not null) return await File.ReadAllBytesAsync(path, ct);
        return await Downloads.GetByteArrayAsync(DvsaRecallFile.Address, ct);
    }
}
