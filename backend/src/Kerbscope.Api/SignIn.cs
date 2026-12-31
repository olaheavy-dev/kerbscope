using System.Collections.Concurrent;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace Kerbscope.Api;

/// <summary>
/// Says who is asking (#568). With <c>NeonAuth__BaseUrl</c> only a sign-in token from Neon counts, and the API checks it
/// itself. Without it nobody is signed in, except the test user of our own testing.
/// https://neon.com/docs/auth/guides/plugins/jwt
/// </summary>
/// <remarks>
/// Only the calls about saved cars ask this, and they ask it themselves, after the visitor's limit. So no other call
/// reads a token or waits for Neon, and bad tokens cannot use the processor without a limit.
/// </remarks>
public sealed class SignIn(bool checksTokens, bool hasTestUser)
{
    /// <summary>The HTTP client that fetches Neon's key list.</summary>
    public const string KeyListClient = "NeonKeyList";

    private const string TokenScheme = "NeonToken";
    private const string Setting = "NeonAuth__BaseUrl";
    private const string UserId = JwtRegisteredClaimNames.Sub;

    /// <summary>
    /// The role of a person who signed in. Neon also signs a token for anybody who asks, with no sign-in and the role
    /// "anonymous", so a good signature alone says nothing. https://neon.com/docs/data-api/access-control
    /// </summary>
    private const string SignedInRole = "authenticated";

    /// <summary>Neon leaves the person's picture out of the token, so this has room to spare.</summary>
    private const int MostTokenBytes = 8 * 1024;

    private const int MostUserIdLetters = 128;

    /// <summary>Enough for two clocks that a time server sets. Microsoft's own value is 5 minutes, a third of a token's life.</summary>
    private static readonly TimeSpan ClockDifference = TimeSpan.FromSeconds(30);

    /// <summary>The id of the person who sent this request, or null when nobody is signed in.</summary>
    public async Task<string?> OwnerIdAsync(HttpContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        if (checksTokens)
        {
            var result = await context.AuthenticateAsync(TokenScheme);
            return result.Principal?.FindFirstValue(UserId);
        }

        // Set by frontend/src/lib/auth.ts on its server. Never read on a live server, or beside real sign-in.
        var testUser = hasTestUser ? context.Request.Headers["X-Dev-User"].FirstOrDefault()?.Trim() : null;
        return string.IsNullOrEmpty(testUser) ? null : testUser;
    }

    /// <returns>True when tokens are checked. The app then needs a default scheme, or this one would run on every call.</returns>
    internal static bool AddTo(WebApplicationBuilder builder, bool isOurTesting)
    {
        // Trimmed, because a secret file with a Windows line ending keeps a "\r" (#273).
        var setting = builder.Configuration["NeonAuth:BaseUrl"]?.Trim() ?? string.Empty;
        var isOn = setting.Length > 0;
        builder.Services.AddSingleton(new SignIn(isOn, isOurTesting));
        if (!isOn)
        {
            return false;
        }

        var address = ReadAddress(setting, isOurTesting);
        builder.Services.AddSingleton<RefusedTokens>();
        builder.Services.AddSingleton(services => ActivatorUtilities.CreateInstance<NeonKeyList>(
            services, address.AbsoluteUri.TrimEnd('/') + "/.well-known/jwks.json"));
        AddKeyListClient(builder.Services);
        builder.Services.AddAuthentication().AddJwtBearer(TokenScheme, _ => { });
        // The library writes why a token was refused, with its issuer and key id, which can be anything. So it gets no
        // log at all: a log filter could be undone by a setting. RefusedTokens writes the kind only.
        builder.Services.AddTransient(services => new JwtBearerHandler(
            services.GetRequiredService<IOptionsMonitor<JwtBearerOptions>>(), NullLoggerFactory.Instance, UrlEncoder.Default));
        builder.Services.AddOptions<JwtBearerOptions>(TokenScheme)
            .Configure<NeonKeyList, RefusedTokens>((options, keys, refused) => Configure(options, address, keys, refused));
        return true;
    }

    /// <summary>No message here holds the value: a password typed in the wrong place would be written to the log.</summary>
    private static Uri ReadAddress(string setting, bool isOurTesting)
    {
        var isRight = !setting.Contains("replace-with-", StringComparison.OrdinalIgnoreCase)
            && setting.All(letter => letter is > ' ' and < '\u007f')
            && Uri.TryCreate(setting, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || (isOurTesting && uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback))
            && uri.AbsolutePath.Trim('/').Length > 0
            && !uri.AbsolutePath.Contains("/.well-known", StringComparison.OrdinalIgnoreCase)
            && uri.Query.Length == 0 && uri.Fragment.Length == 0 && uri.UserInfo.Length == 0;
        return isRight
            ? new Uri(setting)
            : throw new InvalidOperationException(
                $"{Setting} must be the whole address of Neon's auth service: https://, a host and a path, such as " +
                "https://host/database/auth, with no user name, query or fragment. Leave it empty to keep sign-in off.");
    }

    private static void AddKeyListClient(IServiceCollection services)
    {
        var client = services.AddHttpClient(KeyListClient, client =>
        {
            // For the whole answer. People wait for the first one.
            client.Timeout = TimeSpan.FromSeconds(5);
            client.MaxResponseContentBufferSize = 64 * 1024;
        });
#pragma warning disable EXTEXP0001 // As in ProviderHttpClientExtensions: the shared rules would ask four times.
        client.RemoveAllResilienceHandlers();
#pragma warning restore EXTEXP0001
        client.RemoveAllLoggers()
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false, UseCookies = false });
    }

    private static void Configure(JwtBearerOptions options, Uri address, NeonKeyList keys, RefusedTokens refused)
    {
        // Neon sets both to the origin of the address, without its path.
        var origin = address.GetLeftPart(UriPartial.Authority);
        options.MapInboundClaims = false;
        options.IncludeErrorDetails = false;
        options.SaveToken = false;
        options.TokenHandlers.Clear();
        options.TokenHandlers.Add(new JsonWebTokenHandler { MapInboundClaims = false, MaximumTokenSizeInBytes = MostTokenBytes });
        // Only the web handler asks it. The token library would also ask for a new list after a bad signature or issuer.
        options.ConfigurationManager = keys;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidAlgorithms = [Ed25519Key.Algorithm],
            ValidIssuer = origin,
            ValidAudience = origin,
            ValidateIssuerSigningKey = true,
            TryAllIssuerSigningKeys = false,
            RequireSignedTokens = true,
            RequireExpirationTime = true,
            ClockSkew = ClockDifference
        };
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = context =>
            {
                var (id, fault) = ReadPerson(context.SecurityToken);
                if (id is not null)
                {
                    // Only the id goes on. The token also holds an email address and a name.
                    context.Principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(UserId, id)], TokenScheme));
                }
                else
                {
                    refused.Note(fault);
                    context.Fail("The token is not one of a person who signed in.");
                }

                return Task.CompletedTask;
            },
            OnAuthenticationFailed = context =>
            {
                refused.Note(context.Exception.GetType().Name);
                return Task.CompletedTask;
            }
        };
    }

    /// <summary>
    /// Reads the token's own JSON, because the library's claims hide its types: a list of one role looks like a role, and
    /// the number 5 like the text "5".
    /// </summary>
    private static (string? Id, string Fault) ReadPerson(SecurityToken token)
    {
        try
        {
            using var claims = JsonDocument.Parse(
                Base64UrlEncoder.DecodeBytes(((JsonWebToken)token).EncodedPayload),
                new JsonDocumentOptions { AllowDuplicateProperties = false });
            if (ReadText(claims, "role") != SignedInRole)
            {
                return (null, "NotASignedInPerson");
            }

            // One word of plain letters, so that two ids can never be read as one, and the database can keep it.
            return ReadText(claims, UserId) is { Length: > 0 and <= MostUserIdLetters } id
                && id.All(letter => letter is > ' ' and < '\u007f')
                    ? (id, string.Empty)
                    : (null, "NoUsableUserId");
        }
        catch (JsonException)
        {
            // A name that is there twice.
            return (null, "UnclearClaims");
        }
    }

    private static string? ReadText(JsonDocument claims, string name) =>
        claims.RootElement.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}

/// <summary>
/// Writes that a token was refused, with the kind of fault and nothing from the token. Each kind has one line a minute at
/// most, so bad tokens cannot fill the log.
/// </summary>
internal sealed class RefusedTokens(TimeProvider clock, ILogger<SignIn> logger)
{
    private readonly ConcurrentDictionary<string, DateTimeOffset> _written = new(StringComparer.Ordinal);

    public void Note(string kind)
    {
        if (!logger.IsEnabled(LogLevel.Information))
        {
            return;
        }

        var now = clock.GetUtcNow();
        var last = _written.GetOrAdd(kind, DateTimeOffset.MinValue);
        if (now - last >= TimeSpan.FromMinutes(1) && _written.TryUpdate(kind, now, last))
        {
            logger.LogInformation("A sign-in token was refused ({Kind}). At most one line a minute for each kind.", kind);
        }
    }
}
