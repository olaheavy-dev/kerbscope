using System.Globalization;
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
    /// <param name="WithSearch">Our passages and, with the recalls, their part in the search. This asks OpenAI, which costs money.</param>
    /// <param name="DownloadedOn">The day on which a person downloaded <paramref name="RecallsFile"/>.</param>
    public sealed record Command(bool WithSearch, bool WithRecalls, string? RecallsFile = null, DateOnly? DownloadedOn = null);

    /// <summary>Null when the arguments are not this command.</summary>
    public static Command? Read(string[] args) => args switch
    {
        ["ingest"] => new Command(true, true),
        ["ingest", "--only", "passages"] => new Command(true, false),
        ["ingest", "--only", "recall-card"] => new Command(false, true),
        // Without the day, the card would say that an old file is from today.
        ["ingest", "--recalls-file", { Length: > 0 } path, "--downloaded-on", var day]
            when DateOnly.TryParseExact(day, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var downloadedOn)
            => new Command(true, true, path, downloadedOn),
        _ => null
    };

    /// <summary>Gives 0 when every source is as it should be, and 1 when not.</summary>
    public static async Task<int> RunAsync(Command command, IConfiguration configuration, string passagesDirectory, HttpClient? toOpenAi = null, HttpClient? toDvsa = null)
    {
        var connectionString = DatabaseStep.ConnectionString(configuration);
        var options = configuration.GetSection(EmbeddingOptions.SectionName).Get<EmbeddingOptions>() ?? new EmbeddingOptions();
        string problem;
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            problem = "Set ConnectionStrings__kerbscope to the database, with the login of this job.";
        }
        else if (command.WithSearch && options.ApiKey.Length == 0)
        {
            problem = "Set Embeddings__ApiKey to the key of OpenAI.";
        }
        else
        {
            try
            {
                var llm = configuration.GetSection(LlmOptions.SectionName).Get<LlmOptions>() ?? new LlmOptions();
                using var embeddings = command.WithSearch
                    ? new CappedEmbeddingGenerator(
                        options.Connect(toOpenAi), AiPrice.For(EmbeddingOptions.Model), options.RunLimitPounds, llm.DollarsPerPound)
                    : null;
                // One download for the card and the search, so that both have the same file.
                Task<byte[]>? download = null;
                Task<byte[]> RecallsOnceAsync(CancellationToken ct) => download ??= RecallsAsync(command.RecallsFile, toDvsa ?? Downloads, ct);
                var passages = !command.WithSearch ? null : Directory.EnumerateFiles(passagesDirectory, "*.md", SearchOption.AllDirectories)
                    .ToDictionary(path => Path.GetRelativePath(passagesDirectory, path), File.ReadAllText, StringComparer.Ordinal);
                var isDone = await new RagIngestion(connectionString, embeddings, EmbeddingOptions.Model, TimeProvider.System, Console.WriteLine)
                    .RunAsync(
                        passages,
                        command is { WithSearch: true, WithRecalls: true } ? RecallsOnceAsync : null,
                        command.WithSearch ? FixedQuestion.Read(passagesDirectory) : null,
                        command.WithRecalls ? new RecallCardFile(RecallsOnceAsync, command.DownloadedOn) : null);
                if (embeddings is not null) Console.WriteLine($"The embeddings of this run cost at most £{embeddings.SpentPounds:0.0000}, before any VAT.");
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

        await Console.Error.WriteLineAsync($"Kerbscope could not fill its tables. {problem}");
        return 1;
    }

    private static async Task<byte[]> RecallsAsync(string? path, HttpClient downloads, CancellationToken ct)
    {
        if (path is not null) return await File.ReadAllBytesAsync(path, ct);
        return await downloads.GetByteArrayAsync(DvsaRecallFile.Address, ct);
    }
}
