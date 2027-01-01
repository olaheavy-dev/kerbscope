using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Rag;

namespace Kerbscope.Evals;

/// <summary>The trial tool of #668, with a stand-in for OpenAI. These tests are free.</summary>
public sealed class EmbeddingTrialTests
{
    private static readonly Uri Address = new("https://openai.test");

    [Fact]
    public async Task ACallThatCouldPassTheLimit_IsNotMade()
    {
        using var service = new StandIn();
        using var http = new HttpClient(service);
        var client = new EmbeddingClient(http, "key", 0.000001m, 1.3m);

        // 19 bytes at $0.13 for a million tokens is about £0.0000019 at most.
        await Assert.ThrowsAsync<InvalidOperationException>(() => client.EmbedAsync(Address, EmbeddingClient.Large, ["worn brakes"]));

        Assert.Empty(service.Bodies);
        Assert.Equal(0, client.SpentPounds);
    }

    [Fact]
    public async Task TheLimit_CountsTheCallsBefore()
    {
        // One letter counts as 9 tokens at most, so three calls fit and a fourth could pass the limit.
        const decimal limit = 0.0000006m;
        using var service = new StandIn { TokensForAText = 9 };
        using var http = new HttpClient(service);
        var client = new EmbeddingClient(http, "key", limit, 1m);

        await client.EmbedAsync(Address, EmbeddingClient.Small, ["a"]);
        await client.EmbedAsync(Address, EmbeddingClient.Small, ["b"]);
        await client.EmbedAsync(Address, EmbeddingClient.Small, ["c"]);
        await Assert.ThrowsAsync<InvalidOperationException>(() => client.EmbedAsync(Address, EmbeddingClient.Small, ["d"]));

        Assert.Equal(3, service.Bodies.Count);
        Assert.Equal(0.00000054m, client.SpentPounds);
        Assert.True(client.SpentPounds <= limit);
    }

    [Fact]
    public async Task ATextWithANumberPlate_StopsEverything()
    {
        using var service = new StandIn();
        using var http = new HttpClient(service);
        var client = new EmbeddingClient(http, "key", 1m, 1.3m);

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => client.EmbedAsync(Address, EmbeddingClient.Small, ["worn brakes", "is YP17 KRI safe?"]));

        Assert.Empty(service.Bodies);
    }

    [Fact]
    public async Task ARefusal_GivesTheReasonWithoutTheKey()
    {
        using var service = new StandIn { Refusal = """{"error":{"message":"Incorrect API key provided: sk-abc***xyz. Ask us."}}""" };
        using var http = new HttpClient(service);
        var client = new EmbeddingClient(http, "key", 1m, 1.3m);

        var error = await Assert.ThrowsAsync<HttpRequestException>(() => client.EmbedAsync(Address, EmbeddingClient.Small, ["a"]));

        Assert.Equal("401: Incorrect API key provided: [key] Ask us.", error.Message);
        Assert.True(client.SpentPounds > 0, "a failed call counts at the most it could cost");
    }

    [Fact]
    public async Task ManyTexts_KeepTheirOrder()
    {
        using var service = new StandIn();
        using var http = new HttpClient(service);
        var client = new EmbeddingClient(http, "key", 1m, 1.3m);
        var texts = Enumerable.Range(1, 250).Select(length => new string('a', length)).ToList();

        var vectors = await client.EmbedAsync(Address, EmbeddingClient.Small, texts);

        Assert.Equal(3, service.Bodies.Count);
        Assert.Equal(texts.Select(text => (float)text.Length), vectors.Select(vector => vector[0]));
    }

    [Fact]
    public void NoTextOfTheTrial_HoldsANumberPlate() =>
        Assert.All(EmbeddingTrialData.Texts(), text => Assert.Equal(text, Agents.Llm.PromptPrivacy.RedactRegistration(text, null)));

    [Fact]
    public void SavedVectors_KeepTheirLikeness()
    {
        var path = Path.GetTempFileName();
        try
        {
            EmbeddingVectors.From([("a", [0.3f, 0.4f]), ("b", [0.4f, 0.3f]), ("c", [-0.3f, -0.4f])]).Save(path);
            var vectors = EmbeddingVectors.Load(path);

            Assert.Equal(0.96, vectors.Likeness("a", "b"), 0.01);
            Assert.Equal(-1, vectors.Likeness("a", "c"), 0.01);
            Assert.Throws<KeyNotFoundException>(() => vectors.Likeness("a", "a text that changed"));
        }
        finally
        {
            File.Delete(path);
        }
    }

    [Fact]
    public async Task TheChoice_ShowsNoMoreWrongAnswersThanToday()
    {
        var passages = RagQuestions.Passages();
        var trial = new EmbeddingTrial(passages, new NothingFound());
        RagQuestion[] questions = [new("right", "rule", null, "q1", [passages[0].SectionRef]), new("none", "none", null, "q2", [])];
        float[] along = [1f, 0f, 0f], up = [0f, 1f, 0f];
        // The first question is like its passage. The second is a little like every passage, so a low cut-off shows a wrong one.
        var vectors = EmbeddingVectors.From(
        [
            .. EmbeddingTrial.Texts(passages[0]).Select(text => (text, up)),
            .. passages.Skip(1).SelectMany(EmbeddingTrial.Texts).Select(text => (text, along)),
            ("q1", [0f, 1f, 0f]),
            ("q2", [0.4f, 0f, 0.9f])
        ]);

        var choice = await trial.ChooseAsync(vectors, questions);

        Assert.NotNull(choice);
        Assert.Equal(new RagScore(2, 1, 1, 0), choice.Value.Score);
        Assert.True(choice.Value.Variant.CutOff > 0.4);
        Assert.False(choice.Value.Variant.WithWords || choice.Value.Variant.ShortParts);
    }

    private sealed class NothingFound : IRagKnowledgeStore
    {
        public int ChunkCount => 0;

        public Task<IReadOnlyList<RagSearchHit>> SearchAsync(RagSearchRequest request, CancellationToken ct = default) =>
            Task.FromResult<IReadOnlyList<RagSearchHit>>([]);
    }

    /// <summary>Answers with the length of each text, last one first.</summary>
    private sealed class StandIn : HttpMessageHandler
    {
        public List<string> Bodies { get; } = [];

        public int TokensForAText { get; init; } = 1;

        public string? Refusal { get; init; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = await request.Content!.ReadAsStringAsync(cancellationToken);
            Bodies.Add(body);
            if (Refusal is not null)
            {
                return new(HttpStatusCode.Unauthorized) { Content = new StringContent(Refusal) };
            }

            using var json = JsonDocument.Parse(body);
            var data = json.RootElement.GetProperty("input").EnumerateArray()
                .Select((text, index) => new { index, embedding = new[] { text.GetString()!.Length, 1f } }).Reverse().ToList();
            var answer = JsonSerializer.Serialize(new { data, usage = new { prompt_tokens = data.Count * TokensForAText } });
            return new(HttpStatusCode.OK) { Content = new StringContent(answer, Encoding.UTF8, "application/json") };
        }
    }
}
