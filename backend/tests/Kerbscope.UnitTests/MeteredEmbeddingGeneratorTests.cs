using System.Net;
using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.UnitTests;

/// <summary>A question's vector counts against the £1 a day and the visitor's questions, through OpenAI's own client (#671).</summary>
public sealed class MeteredEmbeddingGeneratorTests
{
    private static readonly DateOnly Today = new(2027, 1, 2);

    /// <summary>At £1 for a dollar, a token costs £0.00000013.</summary>
    private const decimal Token = 0.13m / 1_000_000m;

    [Fact]
    public async Task ACall_CountsWhatOpenAiCounted()
    {
        using var service = new Service();

        await service.AskAsync("can i return it");

        Assert.Equal(new(5 * Token, 0m), await service.Store.ReadAsync(Today));
        Assert.Equal((1, 1), (service.Requests.Count, service.Person.Counted));
    }

    [Fact]
    public async Task WhenTheMoneyIsSpent_NoCallIsMade_AndTheQuestionIsGivenBack()
    {
        using var service = new Service { LimitPounds = 3 * Token };

        var error = await Assert.ThrowsAsync<AiLimitReachedException>(() => service.AskAsync("can i return it"));

        Assert.Equal(AiStop.DailyMoney, error.Stop);
        Assert.Equal((0, 0), (service.Requests.Count, service.Person.Counted));
    }

    [Fact]
    public async Task WhenTheVisitorHasNoQuestionsLeft_NoCallIsMade()
    {
        using var service = new Service { Person = { Most = 0 } };

        var error = await Assert.ThrowsAsync<AiLimitReachedException>(() => service.AskAsync("can i return it"));

        Assert.Equal(AiStop.Visitor, error.Stop);
        Assert.Empty(service.Requests);
    }

    [Fact]
    public async Task OneQuestionWithMoreCalls_CountsOnceForTheVisitor()
    {
        using var service = new Service();

        await service.AskAsync("one");
        await service.AskAsync("two");

        Assert.Equal(1, service.Person.Counted);
    }

    [Fact]
    public async Task ARefusedCall_IsMadeOnce_AndCostsNothing()
    {
        using var service = new Service { Status = HttpStatusCode.TooManyRequests };

        await Assert.ThrowsAnyAsync<Exception>(() => service.AskAsync("can i return it"));

        Assert.Equal(new(0m, 0m), await service.Store.ReadAsync(Today));
        Assert.Single(service.Requests);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ACallWithNoCount_KeepsTheMostThatItCanCost(bool isSilent)
    {
        using var service = new Service { IsSilent = isSilent, HasUsage = false };
        using var stop = new CancellationTokenSource(TimeSpan.FromMilliseconds(isSilent ? 100 : 10_000));

        // "é" has 2 bytes.
        var call = service.AskAsync("café", stop.Token);
        if (isSilent) await Assert.ThrowsAnyAsync<OperationCanceledException>(() => call);
        else await call;

        Assert.Equal(new(5 * Token, 0m), await service.Store.ReadAsync(Today));
    }

    private sealed class Visitor : IPaidQuestionCount
    {
        public int Most { get; set; } = 1;
        public int Counted { get; private set; }
        public bool IsCounted => Counted > 0;
        public bool TryCount()
        {
            if (IsCounted) return true;
            if (Most == 0) return false;
            Counted++;
            return true;
        }

        public void Uncount() => Counted--;
    }

    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2027, 1, 2, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class Service : HttpMessageHandler
    {
        public List<string> Requests { get; } = [];
        public InMemoryAiSpendStore Store { get; } = new();
        public Visitor Person { get; } = new();
        public decimal LimitPounds { get; init; } = 1m;
        public HttpStatusCode Status { get; init; } = HttpStatusCode.OK;
        public bool IsSilent { get; init; }
        public bool HasUsage { get; init; } = true;

        public async Task AskAsync(string question, CancellationToken ct = default)
        {
            var llm = new LlmOptions { DailyLimitPounds = LimitPounds, DollarsPerPound = 1m };
            using var http = new HttpClient(this, disposeHandler: false);
            using var metered = new MeteredEmbeddingGenerator(
                new EmbeddingOptions { ApiKey = "made-up" }.Connect(http),
                new AiDailyLimit(Store, llm, new Clock(), NullLogger<AiDailyLimit>.Instance), llm,
                NullLogger<MeteredEmbeddingGenerator>.Instance, Person);
            await metered.GenerateAsync([question], cancellationToken: ct);
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(await request.Content!.ReadAsStringAsync(cancellationToken));
            if (IsSilent) await Task.Delay(Timeout.Infinite, cancellationToken);
            var vector = Convert.ToBase64String(new byte[EmbeddingOptions.Numbers * sizeof(float)]);
            var usage = HasUsage ? ""","usage":{"prompt_tokens":5,"total_tokens":5}""" : string.Empty;
            return new(Status)
            {
                Content = new StringContent(
                    Status == HttpStatusCode.OK
                        ? $$"""{"object":"list","model":"m","data":[{"object":"embedding","index":0,"embedding":"{{vector}}"}]{{usage}}}"""
                        : """{"error":{"message":"no"}}""",
                    Encoding.UTF8, "application/json")
            };
        }
    }
}
