using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Api;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.Persistence;
using Kerbscope.Infrastructure.Rag;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;

namespace Kerbscope.AcceptanceTests;

/// <summary>The switch of the search by meaning (#671).</summary>
public sealed class GuideSearchStartTests
{
    private const string Nowhere = "Host=127.0.0.1;Port=1;Username=nobody;Password=made-up;Timeout=1";

    [Theory]
    [InlineData(null)]
    [InlineData("false")]
    public async Task Off_NothingOfItIsMade_AndNoKeyIsNeeded(string? isOn)
    {
        await using var server = Server(isOn, key: "", database: "");
        using var client = server.CreateClient();

        using var scope = server.Services.CreateScope();

        Assert.Null(scope.ServiceProvider.GetService<IGuideSearch>());
        Assert.Null(scope.ServiceProvider.GetService<AiDailyLimit>());
    }

    [Theory]
    [InlineData("", Nowhere, "Embeddings__ApiKey")]
    [InlineData("made-up", "", "ConnectionStrings__kerbscope")]
    public async Task On_WithoutTheKeyOrTheDatabase_TheServerDoesNotStart(string key, string database, string setting)
    {
        await using var server = Server("true", key, database);

        var error = Assert.Throws<InvalidOperationException>(() => server.CreateClient());

        Assert.Contains(setting, error.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("made-up", error.Message, StringComparison.Ordinal);
    }

    /// <summary>No key for the other AI, and a database that does not answer: the money cannot be counted, so nobody is paid.</summary>
    [Fact]
    public async Task On_WithADatabaseThatDoesNotAnswer_ThePersonGetsTodaysAnswer()
    {
        var question = new { message = "My MOT says brake disc fractured", topic = "History" };
        await using var off = Server("false", key: "", database: "");
        await using var on = Server("true", "made-up", Nowhere);

        var today = await AskAsync(off, question);
        var answer = await AskAsync(on, question);

        Assert.Equal("Completed", answer.GetProperty("status").GetString());
        Assert.NotEqual(0, answer.GetProperty("citations").GetArrayLength());
        Assert.Equal(today.GetProperty("citations").GetRawText(), answer.GetProperty("citations").GetRawText());
    }

    /// <summary>The real parts as the server joins them, with the app's own login. Only OpenAI is a stand-in.</summary>
    [DatabaseStepTests.DatabaseFact]
    public async Task On_AQuestionIsAnsweredByMeaning_IsPaidForOnce_AndCountsForTheVisitor()
    {
        await using var schema = await DatabaseStepTests.Schema.MakeAsync();
        await DatabaseSchema.MigrateAsync(schema.Owner);
        using var openAi = new OpenAi();
        using var http = new HttpClient(openAi);
        using var connected = new EmbeddingOptions { ApiKey = "made-up" }.Connect(http);
        var passages = Path.Combine(AppContext.BaseDirectory, "data", "rag-seed");
        var job = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:kerbscope"] = schema.Owner, ["Embeddings:ApiKey"] = "made-up"
        }).Build();
        Assert.Equal(0, await IngestStep.RunAsync(IngestStep.Read(["ingest", "--only", "passages"])!, job, passages, http));
        openAi.Texts.Clear();
        await using var server = Server("true", "made-up", await schema.MakeAppRoleAsync()).WithWebHostBuilder(builder => builder
            .UseSetting("VisitorLimits:AiQuestionsPerDay", "1")
            .ConfigureServices(services => services.AddKeyedSingleton(GuideSearchSetupSwitch, connected)));
        // The first connection can take longer than the limit of a search on a busy computer.
        using (var scope = server.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<LivePassages>().ReadAsync(new float[EmbeddingOptions.Numbers], 1, CancellationToken.None);
        }

        var first = await AskAsync(server, new { message = "My MOT says brake disc fractured on YP17 KRI", topic = "History" });
        var second = await AskAsync(server, new { message = "My MOT says brake disc fractured", topic = "History" });

        // The stand-in says that the question is about road tax, and no word of it is.
        Assert.Equal("UK-VED-V149", first.GetProperty("citations")[0].GetProperty("sectionRef").GetString());
        Assert.Equal(["My MOT says brake disc fractured on [registration]"], openAi.Texts);
        // The visitor had one question, so the second has today's answer.
        Assert.Equal("MOT 1.1.14", second.GetProperty("citations")[0].GetProperty("sectionRef").GetString());
        // 7 tokens at $0.13 for a million, and $1.3158 for £1. The count is written after the answer.
        const string spent = "SELECT concat(spent_pounds, ' ', held_pounds) FROM ai_spend_days";
        for (var i = 0; i < 50 && await schema.ReadAsync(spent) != "0.00000069 0.00000000"; i++) await Task.Delay(100);
        Assert.Equal("0.00000069 0.00000000", await schema.ReadAsync(spent));
    }

    /// <summary>A search that was given up ends late, and must not give back the place that the chat's own call has.</summary>
    [Fact]
    public async Task ThePlaceOfAQuestion_GoesBackOnlyWhenNoCallNeedsIt()
    {
        await using var server = Server("false", key: "", database: "").WithWebHostBuilder(builder =>
            builder.UseSetting("VisitorLimits:AiQuestionsPerDay", "1"));
        using var client = server.CreateClient();
        server.Services.GetRequiredService<IHttpContextAccessor>().HttpContext = new DefaultHttpContext();
        IPaidQuestionCount Question() => server.Services.CreateScope().ServiceProvider.GetRequiredService<IPaidQuestionCount>();
        var question = Question();

        Assert.True(question.TryCount());
        Assert.True(question.TryCount());
        question.Uncount();
        Assert.False(Question().TryCount());

        question.Uncount();
        Assert.True(Question().TryCount());
    }

    /// <summary>The name that the server gives its connection to OpenAI.</summary>
    private const string GuideSearchSetupSwitch = "GuideSearch:IsOn";

    /// <summary>Each passage has a direction of its own, and every question has that of the passage on road tax.</summary>
    private sealed class OpenAi : HttpMessageHandler
    {
        private static readonly IReadOnlyList<RagDocumentChunk> Passages =
            new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed")).Passages;

        public List<string> Texts { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            var texts = body.GetProperty("input").EnumerateArray().Select(text => text.GetString()!).ToList();
            Texts.AddRange(texts);
            var data = texts.Select((text, index) => new { @object = "embedding", index, embedding = Numbers(text) });
            return new()
            {
                Content = JsonContent.Create(new { @object = "list", data, model = "m", usage = new { prompt_tokens = 7, total_tokens = 7 } })
            };
        }

        private static string Numbers(string text)
        {
            var passage = Passages.FirstOrDefault(one => EmbeddingText.Of(one) == text) ?? Passages.Single(one => one.SectionRef == "UK-VED-V149");
            var numbers = new float[EmbeddingOptions.Numbers];
            numbers[Passages.ToList().IndexOf(passage)] = 1f;
            return Convert.ToBase64String(numbers.SelectMany(BitConverter.GetBytes).ToArray());
        }
    }

    private static WebApplicationFactory<Program> Server(string? isOn, string key, string database) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            if (isOn is not null) builder.UseSetting("GuideSearch:IsOn", isOn);
            builder
                .UseSetting("Llm:ApiKey", string.Empty)
                .UseSetting("Embeddings:ApiKey", key)
                // Nothing may leave this computer.
                .UseSetting("Embeddings:Address", "http://127.0.0.1:1/v1")
                .UseSetting("ConnectionStrings:kerbscope", database);
        });

    private static async Task<JsonElement> AskAsync(WebApplicationFactory<Program> server, object question)
    {
        using var client = server.CreateClient();
        using var response = await client.PostAsJsonAsync("/v1/assistant/run", question);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }
}
