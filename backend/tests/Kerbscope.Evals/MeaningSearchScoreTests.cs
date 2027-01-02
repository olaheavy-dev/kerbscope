using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;
using Npgsql;

namespace Kerbscope.Evals;

/// <summary>
/// The search that visitors will get (#671), on the questions that may shape it: the real job fills a real database, and the
/// saved vectors stand in for OpenAI. Free.
/// </summary>
public sealed class MeaningSearchScoreTests
{
    [PostgresFact]
    public async Task TheRealSearch_GivesTheMeasuredResult_ForEachQuestion()
    {
        var schema = $"meaning_{Guid.NewGuid():N}";
        var connection = TestDatabase.In(schema).ConnectionString;
        var folder = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");
        var today = new SeedCorpusKnowledgeStore(folder);
        using var openAi = new Saved();
        await RunAsync($"CREATE SCHEMA {schema}");
        try
        {
            await DatabaseSchema.MigrateAsync(connection);
            var files = Directory.GetFiles(folder, "*.md", SearchOption.AllDirectories).ToDictionary(path => path, File.ReadAllText, StringComparer.Ordinal);
            var said = new List<string>();
            // With the real vectors, so this also holds that each fixed question finds its passage.
            Assert.True(await new RagIngestion(connection, openAi, EmbeddingClient.Large, TimeProvider.System, said.Add)
                .RunAsync(files, null, FixedQuestion.Read(folder)), string.Join("\n", said));
            using var live = new LivePassages(connection, EmbeddingClient.Large);
            var log = new NoFallback();
            var search = new MeaningSearch(today, openAi, live, TimeProvider.System, log);
            // The first connection of a pool is slow, and a fallback here would hide a difference.
            await live.ReadAsync([openAi.Warm], 1, CancellationToken.None);

            var score = await RagQuestions.ScoreAsync(EmbeddingTrialData.ToChooseWith(), async question =>
            {
                var hits = await search.SearchAsync(question.Question, EmbeddingTrial.Typed(question), RagQuestions.Shown, CancellationToken.None);
                IReadOnlyList<string> found = [.. hits.Select(hit => hit.Chunk.SectionRef)];
                Assert.Equal((await PostgresWordsTests.AloneAsync(question)).Take(RagQuestions.Shown), found);
                return found;
            });

            Assert.Equal(new RagScore(112, 86, 91, 10), score);
        }
        finally
        {
            KerbscopeDb.Close(connection);
            await RunAsync($"DROP SCHEMA {schema} CASCADE");
        }
    }

    /// <summary>The paid trial of #674 has no database, so its search must find the same.</summary>
    [Fact]
    public async Task TheSearchOfTheTrial_FindsTheSame()
    {
        using var openAi = new Saved();
        var search = new MeaningInMemory(openAi);

        foreach (var question in EmbeddingTrialData.ToChooseWith())
        {
            var hits = await search.SearchAsync(question.Question, EmbeddingTrial.Typed(question), RagQuestions.Shown, CancellationToken.None);
            Assert.Equal((await PostgresWordsTests.AloneAsync(question)).Take(RagQuestions.Shown), hits.Select(hit => hit.Chunk.SectionRef));
        }

        Assert.Contains(" 0 got no vector", search.Report, StringComparison.Ordinal);
    }

    private static async Task RunAsync(string statement)
    {
        await using var source = NpgsqlDataSource.Create(TestDatabase.In("public").ConnectionString);
#pragma warning disable CA2100 // The name is made in this file.
        await using var command = source.CreateCommand(statement);
#pragma warning restore CA2100
        await command.ExecuteNonQueryAsync();
    }

    private sealed class Saved : IEmbeddingGenerator<string, Embedding<float>>
    {
        private readonly EmbeddingVectors _vectors =
            EmbeddingVectors.Load(Path.Combine(AppContext.BaseDirectory, "Data", EmbeddingTrialData.FileOf(EmbeddingClient.Large)));

        public float[] Warm => _vectors.Of(EmbeddingText.Of(RagQuestions.Passages()[0]));

        public Task<GeneratedEmbeddings<Embedding<float>>> GenerateAsync(
            IEnumerable<string> values, EmbeddingGenerationOptions? options = null, CancellationToken cancellationToken = default) =>
            Task.FromResult(new GeneratedEmbeddings<Embedding<float>>(values.Select(text => new Embedding<float>(_vectors.Of(text)))));

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }

    /// <summary>The search writes a line only when it falls back.</summary>
    private sealed class NoFallback : ILogger<MeaningSearch>
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter) =>
            Assert.Fail(formatter(state, exception));
    }
}
