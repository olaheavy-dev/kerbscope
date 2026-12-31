using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;
using NSec.Cryptography;

namespace Kerbscope.AcceptanceTests;

/// <summary>What the stand-in for Neon gives when its key list is asked for.</summary>
public enum KeyListAnswer { Keys, Error, Hangs, Redirects, TooLarge, NotJson, NotAList, NoUsableKey }

/// <summary>
/// Neon's side of sign-in (#568), on a free port of this computer: keys that the test makes, the page that lists them,
/// and tokens signed with them. Nothing here reaches Neon. Every person is made up.
/// </summary>
internal sealed class StandInForNeon : IAsyncDisposable
{
    private const string AuthPath = "/neondb/auth";
    private const string ListPath = AuthPath + "/.well-known/jwks.json";
    private const string MovedPath = "/moved.json";

    private readonly CancellationTokenSource _stopped = new();
    private WebApplication _app = null!;
    private int _fetches;

    public ConcurrentDictionary<string, Key> Keys { get; } = new();
    public KeyListAnswer Gives { get; set; }

    /// <summary>More entries for the list, each with a comma after it.</summary>
    public string Extra { get; set; } = string.Empty;

    /// <summary>How often anything was asked of this server.</summary>
    public int Fetches => Volatile.Read(ref _fetches);

    public string Origin => _app.Urls.Single();
    public string AuthAddress => Origin + AuthPath;
    public Key One => Keys["one"];

    public static async Task<StandInForNeon> StartAsync()
    {
        var neon = new StandInForNeon();
        neon.Add("one");
        var builder = WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(options => options.Listen(IPAddress.Loopback, 0));
        neon._app = builder.Build();
        neon._app.Run(neon.AnswerAsync);
        await neon._app.StartAsync();
        return neon;
    }

    public Key Add(string keyId) => Keys[keyId] = NewKey();

    public static Key NewKey() => Key.Create(SignatureAlgorithm.Ed25519);

    public static byte[] PublicPart(Key key) => key.PublicKey.Export(KeyBlobFormat.RawPublicKey);

    public string List() =>
        $$"""{"keys":[{{Extra}}{{string.Join(',', Keys.Select(key =>
            $$"""{"kty":"OKP","crv":"Ed25519","alg":"EdDSA","kid":"{{key.Key}}","x":"{{Base64UrlEncoder.Encode(PublicPart(key.Value))}}"}"""))}}]}""";

    private async Task AnswerAsync(HttpContext context)
    {
        Interlocked.Increment(ref _fetches);
        if (context.Request.Path != ListPath && context.Request.Path != MovedPath)
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }

        switch (context.Request.Path == MovedPath ? KeyListAnswer.Keys : Gives)
        {
            case KeyListAnswer.Hangs:
                await Task.Delay(Timeout.Infinite, _stopped.Token).ContinueWith(_ => { }, TaskScheduler.Default);
                return;
            case KeyListAnswer.Error:
                context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
                return;
            case KeyListAnswer.Redirects:
                context.Response.Redirect(Origin + MovedPath);
                return;
            case KeyListAnswer.TooLarge:
                await context.Response.WriteAsync(List() + new string(' ', 200_000));
                return;
            case KeyListAnswer.NotJson:
                await context.Response.WriteAsync("<html>busy</html>");
                return;
            case KeyListAnswer.NotAList:
                await context.Response.WriteAsync("""{"message":"busy"}""");
                return;
            case KeyListAnswer.NoUsableKey:
                await context.Response.WriteAsync("""{"keys":[]}""");
                return;
            default:
                await context.Response.WriteAsync(List());
                return;
        }
    }

    public static long At(double seconds) => DateTimeOffset.UtcNow.AddSeconds(seconds).ToUnixTimeSeconds();

    public static string Part(string text) => Base64UrlEncoder.Encode(text);

    /// <summary>A token as Neon's page shows it, with an email address and a name, for 15 minutes.</summary>
    /// <param name="edit">Changes the JSON of the claims before it is signed, for what a dictionary cannot hold.</param>
    public string Token(
        string person = "person-1", Key? key = null, string? keyId = "one", string algorithm = "EdDSA",
        Action<Dictionary<string, object?>>? change = null, Func<byte[], byte[]>? sign = null, Func<string, string>? edit = null)
    {
        var claims = new Dictionary<string, object?>
        {
            ["iat"] = At(0),
            ["name"] = "Made Up",
            ["email"] = EmailOf(person),
            ["emailVerified"] = true,
            ["role"] = "authenticated",
            ["id"] = person,
            ["sub"] = person,
            ["exp"] = At(900),
            ["iss"] = Origin,
            ["aud"] = Origin
        };
        change?.Invoke(claims);
        var header = new Dictionary<string, string> { ["alg"] = algorithm };
        if (keyId is not null)
        {
            header["kid"] = keyId;
        }

        var body = $"{Part(JsonSerializer.Serialize(header))}.{Part(edit is null ? JsonSerializer.Serialize(claims) : edit(JsonSerializer.Serialize(claims)))}";
        var bytes = Encoding.ASCII.GetBytes(body);
        return $"{body}.{Base64UrlEncoder.Encode(sign is null ? SignatureAlgorithm.Ed25519.Sign(key ?? One, bytes) : sign(bytes))}";
    }

    public static string EmailOf(string person) => string.Create(CultureInfo.InvariantCulture, $"{person}@example.com");

    public async ValueTask DisposeAsync()
    {
        await _stopped.CancelAsync();
        await _app.DisposeAsync();
        _stopped.Dispose();
        foreach (var key in Keys.Values)
        {
            key.Dispose();
        }
    }
}
