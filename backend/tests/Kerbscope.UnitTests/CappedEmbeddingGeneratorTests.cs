using System.Net;
using System.Text;
using System.Text.Json;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;

namespace Kerbscope.UnitTests;

/// <summary>The limit on what one run of the ingestion job can cost, through OpenAI's own client (#670).</summary>
public sealed class CappedEmbeddingGeneratorTests
{
    /// <summary>A million dollars for a million tokens, so one token is one pound.</summary>
    private static readonly AiPrice PoundForAToken = new(1_000_000m, 0m);

    [Fact]
    public async Task A_call_that_could_pass_the_limit_is_not_made()
    {
        using var service = new Service();
        using var capped = service.Capped(limit: 10);

        await capped.GenerateAsync(["12345"]);
        Assert.Equal(1, capped.SpentPounds);
        // 9 are left, and 10 letters could be 10 tokens. "é" has 2 bytes.
        await Assert.ThrowsAsync<SpendingCapException>(() => capped.GenerateAsync(["12345", "123é"]));
        Assert.Equal((1, 1), (service.Requests.Count, capped.SpentPounds));

        await capped.GenerateAsync(["123456789"]);
        Assert.Equal(2, service.Requests.Count);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(0)]
    public void A_rate_that_would_switch_the_limit_off_is_refused(int dollarsPerPound)
    {
        using var service = new Service();

        var error = Assert.Throws<IngestionException>(() => service.Capped(limit: 10, dollarsPerPound));

        Assert.Equal("Llm:DollarsPerPound must be more than 0.", error.Message);
    }

    [Fact]
    public async Task A_call_that_fails_is_made_once_and_counts_in_full()
    {
        using var service = new Service { Status = HttpStatusCode.InternalServerError };
        using var capped = service.Capped(limit: 10);

        var error = await Assert.ThrowsAsync<IngestionException>(() => capped.GenerateAsync(["12345"]));

        Assert.Equal("OpenAI refused the call (500).", error.Message);

        Assert.Equal((1, 5), (service.Requests.Count, capped.SpentPounds));
    }

    [Fact]
    public async Task An_answer_that_never_comes_is_named_and_counts_in_full()
    {
        using var service = new Service { IsSilent = true };
        using var capped = service.Capped(limit: 10);

        var error = await Assert.ThrowsAsync<IngestionException>(() => capped.GenerateAsync(["12345"]));

        Assert.Equal(("OpenAI gave no answer in time.", 5m), (error.Message, capped.SpentPounds));
    }

    [Fact]
    public async Task Asks_for_the_model_and_the_size_of_the_trial()
    {
        using var service = new Service();
        using var capped = service.Capped(limit: 10);

        var made = await capped.GenerateAsync(["a"]);

        var (address, key, body) = service.Requests[0];
        Assert.Equal(("https://api.openai.com/v1/embeddings", "Bearer made-up"), (address, key));
        Assert.Equal((EmbeddingOptions.Model, EmbeddingOptions.Numbers),
            (body.GetProperty("model").GetString(), body.GetProperty("dimensions").GetInt32()));
        Assert.Equal([0.5f, -0.25f], Assert.Single(made).Vector.ToArray());
    }

    private sealed class Service : HttpMessageHandler
    {
        public List<(string Address, string? Key, JsonElement Body)> Requests { get; } = [];
        public bool IsSilent { get; init; }
        public HttpStatusCode Status { get; init; } = HttpStatusCode.OK;

        public CappedEmbeddingGenerator Capped(decimal limit, decimal dollarsPerPound = 1) =>
            new(new EmbeddingOptions { ApiKey = "made-up\r" }.Connect(new HttpClient(this)), PoundForAToken, limit, dollarsPerPound);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var body = JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken));
            Requests.Add((request.RequestUri!.ToString(), request.Headers.Authorization?.ToString(), body));
            if (IsSilent) throw new TaskCanceledException();
            // OpenAI's client asks for the numbers as bytes in base64.
            var numbers = Convert.ToBase64String([.. BitConverter.GetBytes(0.5f), .. BitConverter.GetBytes(-0.25f)]);
            var data = body.GetProperty("input").EnumerateArray().Select((_, index) => new { @object = "embedding", index, embedding = numbers });
            var answer = JsonSerializer.Serialize(new { @object = "list", data, model = "m", usage = new { prompt_tokens = 1, total_tokens = 1 } });
            return new HttpResponseMessage(Status) { Content = new StringContent(answer, Encoding.UTF8, "application/json") };
        }
    }
}
