using System.Net;
using System.Text;
using Kerbscope.Core.Interfaces;
using Kerbscope.Infrastructure.GovUk;

namespace Kerbscope.UnitTests;

public sealed class ProviderErrorTests
{
    private const string Token = """{"access_token":"t","expires_in":3600}""";

    [Theory]
    [InlineData(HttpStatusCode.BadRequest, ProviderFailure.InvalidRegistration)]
    [InlineData(HttpStatusCode.TooManyRequests, ProviderFailure.RateLimited)]
    [InlineData(HttpStatusCode.Forbidden, ProviderFailure.AccessRefused)]
    [InlineData(HttpStatusCode.InternalServerError, ProviderFailure.Unavailable)]
    [InlineData(HttpStatusCode.ServiceUnavailable, ProviderFailure.Unavailable)]
    public async Task Dvla_ErrorAnswersSayWhatWentWrong(HttpStatusCode status, ProviderFailure expected)
    {
        var error = await Assert.ThrowsAsync<ProviderException>(() =>
            Dvla((_, _) => Answer(status, "{}")).LookupVehicleAsync("YP17KRI"));

        Assert.Equal(expected, error.Failure);
        Assert.Equal("DVLA", error.Provider);
        Assert.DoesNotContain("YP17KRI", error.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Dvla_ConnectionFailureTimeoutAndUnreadableAnswerAreUnavailable()
    {
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>>[] failures =
        [
            (_, _) => throw new HttpRequestException("no route"),
            (_, _) => throw new TaskCanceledException("timed out", new TimeoutException()),
            (_, _) => Answer(HttpStatusCode.OK, "<html>maintenance</html>"),
            async (_, _) =>
            {
                var response = await Answer(HttpStatusCode.OK, "{}");
                response.Content.Headers.ContentType!.CharSet = "not-a-charset";
                return response;
            }
        ];

        foreach (var failure in failures)
        {
            var error = await Assert.ThrowsAsync<ProviderException>(() => Dvla(failure).LookupVehicleAsync("YP17KRI"));
            Assert.Equal(ProviderFailure.Unavailable, error.Failure);
        }
    }

    [Fact]
    public async Task Dvla_ACallerWhoLeavesIsNotAProviderFailure()
    {
        using var cts = new CancellationTokenSource();
        await cts.CancelAsync();

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() =>
            Dvla((_, ct) => Task.FromCanceled<HttpResponseMessage>(ct)).LookupVehicleAsync("YP17KRI", cts.Token));
    }

    [Fact]
    public async Task Dvla_KeepsTheWaitTheProviderAsksFor()
    {
        var error = await Assert.ThrowsAsync<ProviderException>(() => Dvla(async (_, _) =>
        {
            var response = await Answer(HttpStatusCode.TooManyRequests, "{}");
            response.Headers.RetryAfter = new(TimeSpan.FromSeconds(90));
            return response;
        }).LookupVehicleAsync("YP17KRI"));

        Assert.Equal(TimeSpan.FromSeconds(90), error.RetryAfter);
    }

    [Theory]
    [InlineData(3600, true)]
    [InlineData(0, false)]
    [InlineData(-3600, false)]
    public async Task Dvla_ReadsAWaitGivenAsADate(int secondsFromNow, bool isUseful)
    {
        var clock = new FixedClock();
        var error = await Assert.ThrowsAsync<ProviderException>(() => Dvla(async (_, _) =>
        {
            var response = await Answer(HttpStatusCode.TooManyRequests, "{}");
            response.Headers.RetryAfter = new(clock.GetUtcNow().AddSeconds(secondsFromNow));
            return response;
        }, clock).LookupVehicleAsync("YP17KRI"));

        Assert.Equal(isUseful, error.RetryAfter is not null);
        if (error.RetryAfter is { } wait)
        {
            Assert.Equal(TimeSpan.FromSeconds(secondsFromNow), wait);
        }
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2024, 2, 29, 12, 0, 0, TimeSpan.Zero);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Dvsa_ReadsARetryDateAtSignInAndAtLookup(bool atSignIn)
    {
        var clock = new FixedClock();
        async Task<HttpResponseMessage> SlowDown(HttpRequestMessage request, CancellationToken ct)
        {
            var response = await Answer(HttpStatusCode.TooManyRequests, "{}");
            response.Headers.RetryAfter = new(clock.GetUtcNow().AddSeconds(90));
            return response;
        }

        var client = Dvsa(atSignIn ? SlowDown : (_, _) => Answer(HttpStatusCode.OK, Token), SlowDown, clock);
        var error = await Assert.ThrowsAsync<ProviderException>(() => client.GetVehicleMotProfileAsync("YP17KRI"));
        Assert.Equal(TimeSpan.FromSeconds(90), error.RetryAfter);
    }

    [Fact]
    public async Task Dvsa_ErrorAnswersSayWhatWentWrong_AndNeverNameThePlate()
    {
        var error = await Assert.ThrowsAsync<ProviderException>(() => Dvsa(
            (_, _) => Answer(HttpStatusCode.OK, Token),
            (_, _) => Answer(HttpStatusCode.ServiceUnavailable, "{}")).GetVehicleMotProfileAsync("YP17KRI"));

        Assert.Equal(ProviderFailure.Unavailable, error.Failure);
        Assert.Equal("DVSA", error.Provider);
        Assert.DoesNotContain("YP17KRI", error.ToString(), StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Dvsa_ARefusedSignInIsOurFault_NotABadPlate()
    {
        var error = await Assert.ThrowsAsync<ProviderException>(() => Dvsa(
            (_, _) => Answer(HttpStatusCode.BadRequest, """{"error":"invalid_client"}"""),
            (_, _) => Answer(HttpStatusCode.OK, "{}")).GetVehicleMotProfileAsync("YP17KRI"));

        Assert.Equal(ProviderFailure.AccessRefused, error.Failure);
        Assert.Contains("ours to fix", error.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Dvsa_AfterAFailedSignIn_EveryoneWaitingGetsTheSameAnswerFromOneRequest()
    {
        var signIns = 0;
        var client = Dvsa(
            async (_, ct) =>
            {
                Interlocked.Increment(ref signIns);
                await Task.Delay(50, ct);
                return await Answer(HttpStatusCode.ServiceUnavailable, "{}");
            },
            (_, _) => Answer(HttpStatusCode.OK, "{}"));

        var people = Enumerable.Range(0, 5)
            .Select(_ => Assert.ThrowsAsync<ProviderException>(() => client.GetVehicleMotProfileAsync("YP17KRI")));
        await Task.WhenAll(people);

        Assert.Equal(1, signIns);
    }

    private static Task<HttpResponseMessage> Answer(HttpStatusCode status, string body) =>
        Task.FromResult(new HttpResponseMessage(status)
        {
            Content = new StringContent(body, Encoding.UTF8, "application/json")
        });

    private static LiveDvlaVesClient Dvla(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer, TimeProvider? clock = null) =>
        new(new HttpClient(new Stub(answer)) { BaseAddress = new Uri("https://dvla.test") },
            new DvlaVesOptions { ApiKey = "test-key" }, clock: clock);

    private static LiveDvsaMotClient Dvsa(
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> signIn,
        Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer,
        TimeProvider? clock = null)
    {
        var options = new DvsaMotOptions
        {
            ClientId = "id",
            ClientSecret = "test-secret",
            ApiKey = "test-key",
            TokenUrl = "https://signin.test/token",
            ScopeUrl = "https://dvsa.test/.default"
        };
        return new LiveDvsaMotClient(
            new HttpClient(new Stub(answer)) { BaseAddress = new Uri("https://dvsa.test") },
            new DvsaOAuthTokenProvider(new HttpClient(new Stub(signIn)), options, clock),
            options, clock: clock);
    }

    private sealed class Stub(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer)
        : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            answer(request, cancellationToken);
    }
}
