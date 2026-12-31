using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Kerbscope.Core.Interfaces;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using NSec.Cryptography;

namespace Kerbscope.AcceptanceTests;

/// <summary>
/// The API checks Neon's sign-in token itself (#568). Every test uses the real API, and a stand-in for Neon with keys of
/// its own.
/// </summary>
public sealed class SignInTokenTests : IAsyncLifetime
{
    private const string Setting = "NeonAuth:BaseUrl";
    private const string Plate = "YP17KRI";
    private const string Other = "LD21VWI";
    private const string List = "/v1/cases/list";
    private const string SaveCar = "/v1/cases/save-car";

    private StandInForNeon _neon = null!;

    public async Task InitializeAsync() => _neon = await StandInForNeon.StartAsync();

    public async Task DisposeAsync() => await _neon.DisposeAsync();

    private WebApplicationFactory<Program> Server(
        string? address = null, Action<IWebHostBuilder>? configure = null, string environment = "Testing") =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment(environment)
                .UseSetting("Llm:ApiKey", string.Empty)
                .UseSetting("ConnectionStrings:kerbscope", string.Empty)
                .UseSetting(Setting, address ?? _neon.AuthAddress)
                .WithRoomForManyRequests();
            configure?.Invoke(builder);
        });

    private static HttpRequestMessage Request(string path, string? token, object? body = null)
    {
        var request = new HttpRequestMessage(body is null ? HttpMethod.Get : HttpMethod.Post, path);
        if (body is not null)
        {
            request.Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json");
        }

        if (token is not null)
        {
            request.Headers.TryAddWithoutValidation("Authorization", $"Bearer {token}");
        }

        return request;
    }

    private static async Task<HttpStatusCode> AskAsync(HttpClient client, string? token, string path = List, object? body = null)
    {
        using var request = Request(path, token, body);
        using var response = await client.SendAsync(request);
        if (response.StatusCode == HttpStatusCode.Unauthorized)
        {
            // It never says why.
            Assert.Empty(await response.Content.ReadAsStringAsync());
            Assert.Empty(response.Headers.WwwAuthenticate);
        }

        return response.StatusCode;
    }

    private static async Task<string[]> PlatesAsync(HttpClient client, string token)
    {
        using var request = Request(List, token);
        using var response = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var list = JsonElement.Parse(await response.Content.ReadAsStringAsync());
        return [.. list.GetProperty("cars").EnumerateArray().Select(car => car.GetProperty("registrationNumber").GetString()!)];
    }

    [Fact]
    public async Task AGoodToken_MakesThePersonTheOwner_ByTheirIdOnly()
    {
        await using var server = Server();
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token(), SaveCar, new { registrationNumber = Plate }));

        Assert.Equal([Plate], await PlatesAsync(client, _neon.Token()));
        var store = server.Services.GetRequiredService<IVehicleCaseMemoryStore>();
        Assert.Single((await store.ListSavedAsync("person-1")).Cars);
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, token: null));
    }

    [Fact]
    public async Task OnlyTheUserId_IsTakenFromAToken()
    {
        await using var server = Server();
        using var scope = server.Services.CreateScope();
        var context = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
        context.Request.Headers.Authorization = $"Bearer {_neon.Token()}";

        var result = await context.AuthenticateAsync("NeonToken");

        Assert.True(result.Succeeded);
        var claim = Assert.Single(result.Principal.Claims);
        Assert.Equal(("sub", "person-1"), (claim.Type, claim.Value));
        Assert.Empty(result.Properties!.GetTokens());
        Assert.False(context.User.Identity?.IsAuthenticated);
    }

    /// <summary>RFC 8037, appendix A.4: a key and a signature that this test did not make.</summary>
    [Fact]
    public void TheExampleInTheStandard_IsAccepted()
    {
        Assert.True(Api.Ed25519Key.TryRead(
            new JsonWebKey { Kty = "OKP", Crv = "Ed25519", Kid = "rfc", X = "11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo" }, out var key));
        var data = "eyJhbGciOiJFZERTQSJ9.RXhhbXBsZSBvZiBFZDI1NTE5IHNpZ25pbmc"u8.ToArray();
        var signature = Base64UrlEncoder.DecodeBytes("hgyY0il_MGCjP0JzlnLWG1PPOt7-09PGcvMg3AIbQR6dWbhijcNR4ki4iylGjg5BhVsPt9g7sVvpAr_MuM0KAg");

        Assert.True(key.HasSigned(data, signature));
        signature[5] ^= 1;
        Assert.False(key.HasSigned(data, signature));
    }

    /// <summary>The computer's clock, moved on by the test. A token is still checked against the real one.</summary>
    private sealed class MovingClock : TimeProvider
    {
        private TimeSpan _moved;

        public override DateTimeOffset GetUtcNow() => System.GetUtcNow() + _moved;
        public override long GetTimestamp() => System.GetTimestamp() + (long)(_moved.TotalSeconds * TimestampFrequency);
        public void Move(TimeSpan time) => _moved += time;
    }

    private readonly MovingClock _clock = new();

    private WebApplicationFactory<Program> ServerWithClock() =>
        Server(configure: builder => builder.ConfigureServices(services => services.AddSingleton<TimeProvider>(_clock)));

    /// <summary>For what happens behind an answer: the key list is read again after the call that asked for it.</summary>
    private static async Task UntilAsync(HttpClient client, string token, HttpStatusCode expected)
    {
        var waited = Stopwatch.StartNew();
        while (await AskAsync(client, token) != expected)
        {
            Assert.True(waited.Elapsed < TimeSpan.FromSeconds(5), $"It never answered {expected}.");
            await Task.Delay(20);
        }
    }

    [Fact]
    public async Task AnEmptyKeyList_MeansNoKeys_AndItHealsAMinuteLater()
    {
        await using var server = ServerWithClock();
        using var client = server.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));

        _neon.Gives = KeyListAnswer.NoUsableKey;
        await AskAsync(client, BadTokens["unknown key id"](_neon));
        await UntilAsync(client, _neon.Token(), HttpStatusCode.Unauthorized);

        _neon.Gives = KeyListAnswer.Keys;
        _clock.Move(TimeSpan.FromSeconds(61));
        await UntilAsync(client, _neon.Token(), HttpStatusCode.OK);
        Assert.Equal(3, _neon.Fetches);
    }

    [Fact]
    public async Task TheLogSaysOnce_WhatIsWrongWithTheKeyList_AlsoWhenThatChanges()
    {
        var log = new KeyListLog();
        await using var server = Server(configure: builder => builder
            .ConfigureLogging(logging => logging.AddFilter<KeyListLog>(null, LogLevel.Information))
            .ConfigureServices(services => services
                .AddSingleton<TimeProvider>(_clock)
                .AddSingleton<ILoggerProvider>(log)));
        using var client = server.CreateClient();
        await AskAsync(client, _neon.Token());

        KeyListAnswer[] given =
        [
            KeyListAnswer.Error, KeyListAnswer.Error, KeyListAnswer.NoUsableKey, KeyListAnswer.NoUsableKey, KeyListAnswer.Keys
        ];
        foreach (var answer in given)
        {
            _neon.Gives = answer;
            var before = _neon.Fetches;
            // The answer before this one may still be on its way in. No new list is asked for until then, and the pause
            // after a failure starts then. So the time moves on, and the call is made again, until a list is asked for.
            await WaitAsync(async () =>
            {
                _clock.Move(TimeSpan.FromSeconds(61));
                await AskAsync(client, BadTokens["unknown key id"](_neon));
                return _neon.Fetches > before;
            });
        }

        await WaitAsync(() => Task.FromResult(log.Lines.Count >= 3));
        Assert.Collection(
            log.Lines,
            line => Assert.Contains("could not be read (status 503)", line, StringComparison.Ordinal),
            line => Assert.Contains("nobody is signed in until it has one", line, StringComparison.Ordinal),
            line => Assert.Contains("can be read again", line, StringComparison.Ordinal));
    }

    private static async Task WaitAsync(Func<Task<bool>> isTrue)
    {
        var waited = Stopwatch.StartNew();
        while (!await isTrue())
        {
            Assert.True(waited.Elapsed < TimeSpan.FromSeconds(5), "It never happened.");
            await Task.Delay(20);
        }
    }

    /// <summary>Only the lines about the key list.</summary>
    private sealed class KeyListLog : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = [];
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            var line = formatter(state, exception);
            if (line.StartsWith("Neon's key list", StringComparison.Ordinal))
            {
                Lines.Enqueue(line);
            }
        }

        public void Dispose()
        {
        }
    }

    [Fact]
    public async Task AfterAQuietNight_TheFirstCallReadsTheListFirst_SoARemovedKeyIsRefused()
    {
        await using var server = ServerWithClock();
        using var client = server.CreateClient();
        var old = _neon.Token();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, old));
        _neon.Add("two");
        _neon.Keys.TryRemove("one", out _);

        _clock.Move(TimeSpan.FromHours(8));

        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, old));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token(key: _neon.Keys["two"], keyId: "two")));
    }

    [Fact]
    public async Task AfterAnHour_TheListIsReadAgain_WithNobodyWaiting()
    {
        await using var server = ServerWithClock();
        using var client = server.CreateClient();
        var old = _neon.Token();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, old));
        _neon.Add("two");
        _neon.Keys.TryRemove("one", out _);

        _clock.Move(TimeSpan.FromMinutes(59));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, old));
        Assert.Equal(1, _neon.Fetches);
        _clock.Move(TimeSpan.FromMinutes(2));
        await UntilAsync(client, old, HttpStatusCode.Unauthorized);
        Assert.InRange(_neon.Fetches, 2, 3);
    }

    [Theory]
    [InlineData(KeyListAnswer.Error)]
    [InlineData(KeyListAnswer.Hangs)]
    [InlineData(KeyListAnswer.NotJson)]
    public async Task AShortOutage_SignsNobodyOut_AndALongOneRefusesEverybody(KeyListAnswer outage)
    {
        await using var server = ServerWithClock();
        using var client = server.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        _neon.Gives = outage;

        _clock.Move(TimeSpan.FromMinutes(119));
        var clock = Stopwatch.StartNew();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        Assert.InRange(clock.Elapsed.TotalSeconds, 0, 3);

        _clock.Move(TimeSpan.FromMinutes(2));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token()));

        _neon.Gives = KeyListAnswer.Keys;
        _clock.Move(TimeSpan.FromSeconds(6));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
    }

    /// <summary>Or anybody could use up the one question a minute just before Neon changes its key.</summary>
    [Fact]
    public async Task OnlyAnUnknownKeyId_AsksForTheListAgain_AndAtMostOnceAMinute()
    {
        await using var server = ServerWithClock();
        using var client = server.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        foreach (var kind in (string[])["another key under a known id", "claims changed after signing", "another issuer", "another audience", "expired", "not a token", "no role"])
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, BadTokens[kind](_neon)));
        }

        await Task.Delay(300);
        Assert.Equal(1, _neon.Fetches);

        await AskAsync(client, BadTokens["unknown key id"](_neon));
        while (_neon.Fetches < 2)
        {
            await Task.Delay(10);
        }

        await Task.Delay(300);
        var two = _neon.Add("two");
        _clock.Move(TimeSpan.FromSeconds(55));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token(key: two, keyId: "two")));
        await Task.Delay(300);
        Assert.Equal(2, _neon.Fetches);
        _clock.Move(TimeSpan.FromSeconds(6));
        await UntilAsync(client, _neon.Token(key: two, keyId: "two"), HttpStatusCode.OK);
        Assert.Equal(3, _neon.Fetches);
    }

    private static string Changed(string token, int part, Func<string, string> change)
    {
        var parts = token.Split('.');
        parts[part] = StandInForNeon.Part(change(Base64UrlEncoder.Decode(parts[part])));
        return string.Join('.', parts);
    }

    private static byte[] Hmac(byte[] key, byte[] data) => HMACSHA256.HashData(key, data);

    private static string Signed(StandInForNeon neon, string claim, object? value) => neon.Token(change: claims =>
    {
        if (value is null)
        {
            claims.Remove(claim);
        }
        else
        {
            claims[claim] = value;
        }
    });

    internal static readonly Dictionary<string, Func<StandInForNeon, string>> BadTokens = new()
    {
        ["claims changed after signing"] = n => Changed(n.Token(), 1, text => text.Replace("person-1", "person-2", StringComparison.Ordinal)),
        ["header changed after signing"] = n => Changed(n.Token(), 0, text => text.Replace("}", ",\"typ\":\"JWT\"}", StringComparison.Ordinal)),
        ["expired"] = n => n.Token(change: c => (c["iat"], c["exp"]) = (StandInForNeon.At(-1200), StandInForNeon.At(-300))),
        ["expired just past the clock difference"] = n => Signed(n, "exp", StandInForNeon.At(-40)),
        ["no end time"] = n => Signed(n, "exp", null),
        ["not yet valid"] = n => Signed(n, "nbf", StandInForNeon.At(300)),
        ["not yet valid, just past the clock difference"] = n => Signed(n, "nbf", StandInForNeon.At(60)),
        ["another issuer"] = n => Signed(n, "iss", "https://ep-other.example"),
        ["issuer with the path"] = n => Signed(n, "iss", n.AuthAddress),
        ["no issuer"] = n => Signed(n, "iss", null),
        ["another audience"] = n => Signed(n, "aud", "https://ep-other.example"),
        ["no audience"] = n => Signed(n, "aud", null),
        ["alg none, no signature"] = n => n.Token(algorithm: "none", sign: _ => []),
        ["alg none, no key id"] = n => n.Token(keyId: null, algorithm: "none", sign: _ => []),
        ["alg none, real signature"] = n => n.Token(algorithm: "none"),
        ["HMAC with the public key"] = n => n.Token(algorithm: "HS256", sign: b => Hmac(StandInForNeon.PublicPart(n.One), b)),
        ["HMAC with the public key as text"] = n => n.Token(
            algorithm: "HS256", sign: b => Hmac(Encoding.ASCII.GetBytes(Base64UrlEncoder.Encode(StandInForNeon.PublicPart(n.One))), b)),
        ["HMAC that says EdDSA"] = n => n.Token(sign: b => HMACSHA512.HashData(StandInForNeon.PublicPart(n.One), b)),
        ["a real signature that names another kind"] = n => n.Token(algorithm: "ES256"),
        ["another key under a known id"] = n => n.Token(key: StandInForNeon.NewKey()),
        ["unknown key id"] = n => n.Token(key: StandInForNeon.NewKey(), keyId: "two"),
        ["a real signature with no key id"] = n => n.Token(keyId: null),
        ["short signature"] = n => n.Token(sign: _ => new byte[63]),
        ["long signature"] = n => n.Token(sign: b => [.. SignatureAlgorithm.Ed25519.Sign(n.One, b), 0]),
        ["empty signature"] = n => n.Token(sign: _ => []),
        ["not a token"] = _ => "hello",
        ["three empty parts"] = _ => "..",
        ["no user id"] = n => Signed(n, "sub", null),
        ["empty user id"] = n => Signed(n, "sub", ""),
        ["blank user id"] = n => Signed(n, "sub", " "),
        ["user id with a space at its end"] = n => Signed(n, "sub", "person-1 "),
        ["user id with a null letter"] = n => Signed(n, "sub", "person-1\0"),
        ["user id of 129 letters"] = n => Signed(n, "sub", new string('a', 129)),
        ["two user ids"] = n => Signed(n, "sub", (string[])["person-1", "person-2"]),
        ["user id that is a number"] = n => Signed(n, "sub", 5),
        ["user id twice"] = n => n.Token(edit: json => json.Replace("\"sub\":", "\"sub\":\"person-2\",\"sub\":", StringComparison.Ordinal)),
        ["user id with half a letter"] = n => n.Token(edit: json => json.Replace("\"sub\":\"person-1\"", "\"sub\":\"\\ud800\"", StringComparison.Ordinal)),
        ["Neon's token for a visitor with no sign-in"] = n => Signed(n, "role", "anonymous"),
        ["no role"] = n => Signed(n, "role", null),
        ["role of an administrator"] = n => Signed(n, "role", "admin"),
        ["role in capitals"] = n => Signed(n, "role", "Authenticated"),
        ["role with a space"] = n => Signed(n, "role", "authenticated "),
        ["empty role"] = n => Signed(n, "role", ""),
        ["list of one role"] = n => Signed(n, "role", (string[])["authenticated"]),
        ["list of two roles"] = n => Signed(n, "role", (string[])["anonymous", "authenticated"]),
        ["role that is not text"] = n => Signed(n, "role", true),
        ["role with half a letter"] = n => n.Token(edit: json => json.Replace("\"role\":\"authenticated\"", "\"role\":\"\\ud800\"", StringComparison.Ordinal)),
        ["name of a claim with half a letter"] = n => n.Token(edit: json => json.Replace("\"id\":", "\"\\ud800\":", StringComparison.Ordinal)),
        ["role twice, the good one last"] = n => n.Token(edit: json => json.Replace("\"role\":", "\"role\":\"anonymous\",\"role\":", StringComparison.Ordinal)),
        ["role twice, the good one first"] = n => n.Token(edit: json => json.Replace("\"id\":", "\"role\":\"anonymous\",\"id\":", StringComparison.Ordinal)),
        ["over 8 KB"] = n => Signed(n, "name", new string('a', 9_000))
    };

    public static TheoryData<string> Bad => [.. BadTokens.Keys];

    [Theory]
    [MemberData(nameof(Bad))]
    public async Task ABadToken_IsRefused_AndAGoodOneStillWorks(string kind)
    {
        await using var server = Server();
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, BadTokens[kind](_neon)));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
    }

    [Fact]
    public async Task ASmallClockDifference_IsAllowed_AndTheLongestUserId()
    {
        await using var server = Server();
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, Signed(_neon, "exp", StandInForNeon.At(-15))));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, Signed(_neon, "nbf", StandInForNeon.At(15))));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, Signed(_neon, "sub", new string('a', 128))));
    }

    /// <summary>Read from the server itself, so a call that is added later is tested too.</summary>
    [Theory]
    [InlineData(null)]
    [InlineData("claims changed after signing")]
    public async Task EveryCallAboutSavedCars_AsksForAGoodToken_AndHasAVisitorLimit(string? kind)
    {
        await using var server = Server();
        using var client = server.CreateClient();
        await AskAsync(client, _neon.Token(), SaveCar, new { registrationNumber = Plate });
        var calls = server.Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()
            .Where(call => call.RoutePattern.RawText!.StartsWith("/v1/cases/", StringComparison.Ordinal)).ToList();

        Assert.Equal(8, calls.Count);
        foreach (var call in calls)
        {
            Assert.NotNull(call.Metadata.GetMetadata<Api.VisitorLimit>());
            var isGet = call.Metadata.GetMetadata<HttpMethodMetadata>()!.HttpMethods.Contains("GET");
            Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(
                client, kind is null ? null : BadTokens[kind](_neon), call.RoutePattern.RawText!,
                isGet ? null : new { registrationNumber = Plate }));
        }

        Assert.Equal([Plate], await PlatesAsync(client, _neon.Token()));
    }

    [Fact]
    public async Task TwoPeopleAtTheSameTime_EachGetTheirOwnCars()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        await AskAsync(client, _neon.Token("anna"), SaveCar, new { registrationNumber = Plate });
        await AskAsync(client, _neon.Token("ben"), SaveCar, new { registrationNumber = Other });

        await Task.WhenAll(Enumerable.Range(0, 200).Select(async i =>
        {
            var (person, car) = i % 2 == 0 ? ("anna", Plate) : ("ben", Other);
            Assert.Equal([car], await PlatesAsync(client, _neon.Token(person)));
        }));
    }

    /// <summary>The header of our own testing must not work beside a real sign-in, or instead of one.</summary>
    [Fact]
    public async Task WithTheSetting_TheTestUserIsNobody_InOurOwnTestingToo()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "ben");
        await server.Services.GetRequiredService<IVehicleCaseMemoryStore>()
            .SaveCarAsync("ben", new SavedCar(Other, "mock", "mock", "FORD", null, null, new DateOnly(2026, 12, 30)));

        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, token: null));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, BadTokens["expired"](_neon)));
        Assert.Empty(await PlatesAsync(client, _neon.Token("anna")));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  ")]
    public async Task WithNoSetting_NobodyIsSignedIn_AndNothingIsFetched(string? address)
    {
        await using var live = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
            MadeUpCarsTests.AsLive(builder).UseSetting(Setting, address));
        using var client = live.CreateClient();
        client.DefaultRequestHeaders.Add("X-Dev-User", "ben");

        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token()));
        Assert.Equal(0, _neon.Fetches);

        // Our own testing keeps its test user, and a token beside it counts for nothing.
        await using var testing = Server(address ?? string.Empty);
        using var tester = testing.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(tester, _neon.Token()));
        tester.DefaultRequestHeaders.Add("X-Dev-User", "ben");
        Assert.Equal(HttpStatusCode.OK, await AskAsync(tester, _neon.Token()));
        Assert.Equal(0, _neon.Fetches);
    }

    /// <summary>The live server only takes https, so there the list comes from inside the test and not from a port.</summary>
    private sealed class ListByHttps(StandInForNeon neon) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(request.RequestUri!.AbsoluteUri == LiveOrigin + "/neondb/auth/.well-known/jwks.json"
                ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(neon.List()) }
                : new HttpResponseMessage(HttpStatusCode.NotFound));
    }

    private const string LiveOrigin = "https://ep-made-up.example.com";

    private WebApplicationFactory<Program> Live(string? mcp = null) =>
        Server(LiveOrigin + "/neondb/auth/", builder =>
        {
            MadeUpCarsTests.AsLive(builder).ConfigureServices(services =>
                services.AddHttpClient("NeonKeyList").ConfigurePrimaryHttpMessageHandler(() => new ListByHttps(_neon)));
            if (mcp is not null)
            {
                builder.UseSetting("Mcp:EndpointEnabled", mcp);
            }
        }, "Production");

    private string LiveToken() => _neon.Token(change: claims => claims["iss"] = claims["aud"] = LiveOrigin);

    [Fact]
    public async Task OnTheLiveServer_OnlyARealTokenCounts()
    {
        await using var server = Live();
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, LiveToken()));
        client.DefaultRequestHeaders.Add("X-Dev-User", "ben");
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, token: null));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token()));
    }

    [Theory]
    [InlineData(null, HttpStatusCode.NotFound)]
    [InlineData("true", HttpStatusCode.Unauthorized)]
    public async Task AGoodToken_DoesNotOpenTheToolsForOtherAssistants(string? endpointSetting, HttpStatusCode expected)
    {
        await using var server = Live(endpointSetting);
        using var client = server.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, LiveToken()));

        using var call = Request("/mcp", LiveToken(), new
        {
            jsonrpc = "2.0",
            id = 1,
            method = "initialize",
            @params = new { protocolVersion = "2025-06-18", capabilities = new { }, clientInfo = new { name = "test", version = "1" } }
        });
        call.Headers.Accept.ParseAdd("application/json, text/event-stream");
        using var response = await client.SendAsync(call);

        Assert.Equal(expected, response.StatusCode);
    }

    private static readonly (string Path, object? Body)[] OpenCalls =
    [
        ("/health/live", null),
        ("/v1/vehicles/sample-cars", null),
        ("/v1/vehicles/audit", new { registrationNumber = Plate }),
        ("/v1/assistant/run", new { message = "Check the MOT history", registrationNumber = Plate, topic = "History" }),
        ("/v1/assistant/stream", new { message = "Check the MOT history", registrationNumber = Plate, topic = "History" }),
        ("/v1/assistant/ratings", new { id = "6f9d4d3e-6f1f-4f0e-8d5b-0f6b1c2d3e4f", topic = "mot-history-analyst", factIds = Array.Empty<string>(), isHelpful = true, reasons = Array.Empty<string>() }),
        ("/v1/verifiers/quote-check", new { lines = new[] { new { description = "Front brake pads", amountGbp = 180m, noVat = false } }, vatMode = "Added" })
    ];

    [Theory]
    [InlineData(KeyListAnswer.Keys)]
    [InlineData(KeyListAnswer.Hangs)]
    [InlineData(KeyListAnswer.Error)]
    public async Task EveryOtherCall_AnswersWithAnyToken_AndNeverAsksNeon(KeyListAnswer answer)
    {
        _neon.Gives = answer;
        await using var server = Server();
        using var client = server.CreateClient();

        foreach (var (path, body) in OpenCalls)
        {
            var without = await AskAsync(client, token: null, path, body);
            Assert.True((int)without is 200 or 204, $"{path}: {without}");
            foreach (var token in (string[])[_neon.Token(), BadTokens["expired"](_neon), BadTokens["unknown key id"](_neon), "hello"])
            {
                Assert.Equal(without, await AskAsync(client, token, path, body));
            }
        }

        Assert.Equal(0, _neon.Fetches);
    }

    [Fact]
    public async Task WhileNeonHangs_SavedCarsAreRefusedInTime_AndACarCheckDoesNotWait()
    {
        _neon.Gives = KeyListAnswer.Hangs;
        await using var server = Server();
        using var client = server.CreateClient();
        await AskAsync(client, token: null, "/v1/vehicles/audit", new { registrationNumber = Plate });

        var clock = Stopwatch.StartNew();
        var saved = Task.WhenAll(Enumerable.Range(0, 100).Select(_ => AskAsync(client, _neon.Token())));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token(), "/v1/vehicles/audit", new { registrationNumber = Plate }));
        Assert.False(saved.IsCompleted);
        var answers = await saved;

        Assert.All(answers, status => Assert.Equal(HttpStatusCode.Unauthorized, status));
        // One wait of 5 seconds for all of them, and not one each.
        Assert.InRange(clock.Elapsed.TotalSeconds, 4, 9);
        Assert.InRange(_neon.Fetches, 1, 2);
    }

    [Theory]
    [InlineData(KeyListAnswer.Error)]
    [InlineData(KeyListAnswer.Redirects)]
    [InlineData(KeyListAnswer.TooLarge)]
    [InlineData(KeyListAnswer.NotJson)]
    [InlineData(KeyListAnswer.NotAList)]
    public async Task WithNoGoodKeyList_SavedCarsAreRefused_WithFewFetches_AndItHealsByItself(KeyListAnswer answer)
    {
        _neon.Gives = answer;
        await using var server = ServerWithClock();
        using var client = server.CreateClient();

        var answers = await Task.WhenAll(Enumerable.Range(0, 100).Select(_ => AskAsync(client, _neon.Token())));
        Assert.All(answers, status => Assert.Equal(HttpStatusCode.Unauthorized, status));
        Assert.InRange(_neon.Fetches, 1, 2);

        _neon.Gives = KeyListAnswer.Keys;
        // Refused without a question to Neon until the 5 seconds are over.
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token()));
        _clock.Move(TimeSpan.FromSeconds(4));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token()));
        _clock.Move(TimeSpan.FromSeconds(2));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));

        // A list that was read goes on working.
        _neon.Gives = answer;
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, BadTokens["unknown key id"](_neon)));
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
    }

    /// <summary>A person who leaves must not stop the fetch that others wait for.</summary>
    [Fact]
    public async Task AVisitorWhoLeaves_DoesNotStopTheFirstFetch()
    {
        _neon.Gives = KeyListAnswer.Hangs;
        await using var server = Server();
        // The test server's client waits for the server even when it leaves, so this one needs a real connection.
        server.UseRealServer();
        using var client = server.CreateClient();
        using var leaves = new CancellationTokenSource();
        using var request = Request(List, _neon.Token());
        var first = client.SendAsync(request, leaves.Token);
        var asked = Stopwatch.StartNew();
        while (_neon.Fetches == 0)
        {
            Assert.True(asked.Elapsed < TimeSpan.FromSeconds(20), "The key list was never asked for.");
            await Task.Delay(10);
        }

        await leaves.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first);
        var clock = Stopwatch.StartNew();
        await AskAsync(client, _neon.Token());

        // Still waiting for the same fetch, so nobody can make the others be refused at once by leaving.
        Assert.InRange(clock.Elapsed.TotalSeconds, 2, 9);
        Assert.InRange(_neon.Fetches, 1, 2);
    }

    [Fact]
    public async Task ANewKey_WorksWithoutARestart_AndTheRemovedOneStops()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        var old = _neon.Token();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, old));
        _neon.Add("two");
        _neon.Keys.TryRemove("one", out _);

        var refused = 0;
        while (await AskAsync(client, _neon.Token(key: _neon.Keys["two"], keyId: "two")) != HttpStatusCode.OK)
        {
            Assert.True(++refused < 50, "The new key never worked.");
            await Task.Delay(100);
        }

        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, old));
        Assert.InRange(_neon.Fetches, 2, 3);
    }

    [Fact]
    public async Task ManyUnknownKeyIds_DoNotMakeManyFetches()
    {
        await using var server = Server();
        using var client = server.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        using var stranger = StandInForNeon.NewKey();

        for (var round = 0; round < 5; round++)
        {
            var answers = await Task.WhenAll(Enumerable.Range(0, 100)
                .Select(i => AskAsync(client, _neon.Token(key: stranger, keyId: $"unknown-{round}-{i}"))));
            Assert.All(answers, status => Assert.Equal(HttpStatusCode.Unauthorized, status));
            await Task.Delay(300);
        }

        // One for the first token, and one for the first unknown id. The next may come a minute later.
        Assert.InRange(_neon.Fetches, 1, 2);
    }

    [Fact]
    public async Task OtherKindsOfKey_AndBrokenOnes_ArePassedOver()
    {
        using var rsa = RSA.Create(2048);
        var numbers = rsa.ExportParameters(false);
        _neon.Extra = $$"""
            {"kty":"oct","kid":"hmac","k":"c2VjcmV0"},
            {"kty":"RSA","kid":"rsa","alg":"RS256","n":"{{Base64UrlEncoder.Encode(numbers.Modulus)}}","e":"{{Base64UrlEncoder.Encode(numbers.Exponent)}}"},
            {"kty":"OKP","crv":"X25519","kid":"x","x":"11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo"},
            {"kty":"OKP","crv":"Ed25519","kid":"short","x":"AAAA"},
            {"kty":"OKP","crv":"Ed25519","kid":"broken","x":"!!!"},
            """;
        await using var server = Server();
        using var client = server.CreateClient();

        Assert.Equal(HttpStatusCode.OK, await AskAsync(client, _neon.Token()));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(
            client, _neon.Token(keyId: "hmac", algorithm: "HS256", sign: b => Hmac("secret"u8.ToArray(), b))));
        Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, _neon.Token(
            keyId: "rsa", algorithm: "RS256", sign: b => rsa.SignData(b, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1))));
    }

    /// <summary>The limit comes before the check, so bad tokens cannot use the processor without end.</summary>
    [Fact]
    public async Task ManyBadTokensOfOneVisitor_MeetTheVisitorLimit_BeforeTheCheck()
    {
        await using var server = Server(configure: builder => builder.UseSetting("VisitorLimits:Burst", "5"));
        using var client = server.CreateClient();
        client.DefaultRequestHeaders.Add("X-Kerbscope-Visitor", new string('a', 64));
        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, await AskAsync(client, "hello"));
        }

        // An unknown key id would ask for the list again, so no second fetch means no check.
        Assert.Equal(HttpStatusCode.TooManyRequests, await AskAsync(client, BadTokens["unknown key id"](_neon)));
        await Task.Delay(300);
        Assert.Equal(1, _neon.Fetches);
    }

    private const string Marker = "zz-marker";

    [Theory]
    [InlineData("Production", "http://zz-marker.example.com/neondb/auth")]
    [InlineData("Production", "http://127.0.0.1/zz-marker/auth")]
    [InlineData("Testing", "http://zz-marker.example.com/neondb/auth")]
    [InlineData("Production", "https://zz-marker.example.com")]
    [InlineData("Production", "https://zz-marker.example.com/")]
    [InlineData("Production", "https://zz-marker:secret@ep.example.com/neondb/auth")]
    [InlineData("Production", "https://ep.example.com/neondb/auth?zz-marker=1")]
    [InlineData("Production", "https://ep.example.com/neondb/auth#zz-marker")]
    [InlineData("Production", "https://ep.example.com/zz-marker/auth/.well-known/jwks.json")]
    [InlineData("Production", "https://replace-with-zz-marker/neondb/auth")]
    [InlineData("Production", "zz-marker")]
    [InlineData("Production", "/zz-marker/auth")]
    [InlineData("Production", "ftp://zz-marker.example.com/neondb/auth")]
    [InlineData("Production", "https://ep.example.com/zz-marker /auth")]
    public async Task AWrongSetting_StopsTheStart_AndNamesItWithoutItsValue(string environment, string address)
    {
        await using var server = Server(address, builder => MadeUpCarsTests.AsLive(builder, environment), environment);

        var reason = Assert.Throws<InvalidOperationException>(() => server.CreateClient()).ToString();

        Assert.Contains("NeonAuth__BaseUrl", reason, StringComparison.Ordinal);
        Assert.DoesNotContain(Marker, reason, StringComparison.Ordinal);
        Assert.DoesNotContain("secret", reason, StringComparison.Ordinal);
    }
}
