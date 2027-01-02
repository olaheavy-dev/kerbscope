using System.Net;
using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Interfaces;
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

    /// <summary>A search that was given up ends late, after the chat's own call has the place (#671).</summary>
    [Fact]
    public async Task ACallThatIsNotMade_LeavesThePlaceOfAnotherOne()
    {
        using var service = new Service { LimitPounds = 5 * Token };
        await service.AskAsync("12345");

        await Assert.ThrowsAsync<AiLimitReachedException>(() => service.AskAsync("12345"));

        Assert.Equal((1, 1), (service.Requests.Count, service.Person.Counted));
    }

    [Fact]
    public async Task TheAnswerDoesNotWaitForTheCount()
    {
        var store = new NeverSettles();
        using var service = new Service(store);

        await service.AskAsync("can i return it").WaitAsync(TimeSpan.FromSeconds(1));

        Assert.True(store.IsAsked);
    }

    [Fact]
    public async Task ALostConnection_KeepsTheMostThatItCanCost()
    {
        using var service = new Service { IsLost = true };

        await Assert.ThrowsAnyAsync<Exception>(() => service.AskAsync("12345678"));

        Assert.Equal(new(8 * Token, 0m), await service.Store.ReadAsync(Today));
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
        public int Counted => Math.Min(_calls, 1);
        private int _calls;

        public bool TryCount()
        {
            if (Most == 0) return false;
            _calls++;
            return true;
        }

        public void Uncount() => _calls--;
    }

    private sealed class Clock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2027, 1, 2, 12, 0, 0, TimeSpan.Zero);
    }

    private sealed class NeverSettles : IAiSpendStore
    {
        public bool IsAsked { get; private set; }

        public Task<bool> TryHoldAsync(DateOnly day, decimal pounds, decimal limitPounds, CancellationToken ct = default) => Task.FromResult(true);

        public async Task<AiSpend> SettleAsync(DateOnly day, decimal heldPounds, decimal costPounds, CancellationToken ct = default)
        {
            IsAsked = true;
            await Task.Delay(Timeout.Infinite, ct);
            return new(0m, 0m);
        }

        public Task<AiSpend> ReadAsync(DateOnly day, CancellationToken ct = default) => Task.FromResult(new AiSpend(0m, 0m));
    }

    private sealed class Service(IAiSpendStore? store = null) : HttpMessageHandler
    {
        public List<string> Requests { get; } = [];
        public IAiSpendStore Store { get; } = store ?? new InMemoryAiSpendStore();
        public Visitor Person { get; } = new();
        public decimal LimitPounds { get; init; } = 1m;
        public HttpStatusCode Status { get; init; } = HttpStatusCode.OK;
        public bool IsSilent { get; init; }
        public bool IsLost { get; init; }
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
            if (IsLost) throw new HttpRequestException("The connection was lost.");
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
