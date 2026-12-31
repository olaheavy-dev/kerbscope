using System.Diagnostics.CodeAnalysis;
using System.Net;
using System.Text.Json;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using NSec.Cryptography;

namespace Kerbscope.Api;

/// <summary>
/// Keeps Neon's list of public keys. Neon has no OpenID discovery page, only the list. Microsoft's ConfigurationManager
/// is not used, because it goes on with an old list for as long as Neon does not answer, and gives an old list once more
/// after a quiet night. Then a key that Neon removed would still work.
/// </summary>
/// <remarks>
/// It gives an empty list and never an error, so that the caller gets a 401 and not a 500. The times come from a clock
/// that only goes forward, so a correction of the computer's time changes nothing here.
/// </remarks>
internal sealed class NeonKeyList(string address, IHttpClientFactory clients, TimeProvider clock, ILogger<NeonKeyList> logger)
    : IConfigurationManager<OpenIdConnectConfiguration>
{
    /// <summary>From this age the list is read again, with nobody waiting.</summary>
    private static readonly TimeSpan GoodFor = TimeSpan.FromHours(1);

    /// <summary>From this age the list is never used. The hour between the two is for a short failure at Neon.</summary>
    private static readonly TimeSpan NeverUsedAfter = TimeSpan.FromHours(2);

    /// <summary>Unknown key ids ask for the list again at most this often, because anybody can make one up.</summary>
    private static readonly TimeSpan BetweenUnknownKeys = TimeSpan.FromMinutes(1);

    /// <summary>Or a failure would make each visitor wait for one of their own.</summary>
    private static readonly TimeSpan PauseAfterFailure = TimeSpan.FromSeconds(5);

    private readonly Lock _door = new();
    private OpenIdConnectConfiguration? _list;
    private long _readAt;
    private long? _failedAt;
    private long? _unknownKeyAt;
    private Task? _reading;
    private State _logged;

    /// <summary>The keys that may be used now. Waits for Neon only when there is no list that is young enough.</summary>
    public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(CancellationToken cancel)
    {
        if (Current(out var isOld) is { } list)
        {
            if (isOld)
            {
                _ = ReadAgain();
            }

            return list;
        }

        // Not stopped with the caller: others wait for the same answer, and the HTTP client stops after 5 seconds.
        await ReadAgain();
        return Current(out _) ?? new OpenIdConnectConfiguration();
    }

    /// <summary>The token library calls this for a key id that is not in the list, and for no other fault.</summary>
    public void RequestRefresh()
    {
        lock (_door)
        {
            if (IsWithin(_unknownKeyAt, BetweenUnknownKeys) || _list is null || !CanRead)
            {
                return;
            }

            _unknownKeyAt = clock.GetTimestamp();
            _ = ReadAgain();
        }
    }

    private bool CanRead => _reading is null && !IsWithin(_failedAt, PauseAfterFailure);

    private bool IsWithin(long? since, TimeSpan time) => since is { } start && clock.GetElapsedTime(start) < time;

    private OpenIdConnectConfiguration? Current(out bool isOld)
    {
        lock (_door)
        {
            isOld = !IsWithin(_readAt, GoodFor);
            return IsWithin(_readAt, NeverUsedAfter) ? _list : null;
        }
    }

    /// <summary>One question at a time, which all callers share.</summary>
    private Task ReadAgain()
    {
        lock (_door)
        {
            if (CanRead)
            {
                _reading = Task.Run(ReadAsync);
            }

            return _reading ?? Task.CompletedTask;
        }
    }

    private async Task ReadAsync()
    {
        // The age counts from the question: Neon can remove a key while its answer is on the way.
        var askedAt = clock.GetTimestamp();
        OpenIdConnectConfiguration? found = null;
        string? reason = null;
        try
        {
            found = ReadKeys(await FetchAsync());
        }
#pragma warning disable CA1031 // Every failure means the same here: there is no new list.
        catch (Exception error)
#pragma warning restore CA1031
        {
            // Only the status or the kind of error, and not its text.
            reason = error is HttpRequestException { StatusCode: { } status } ? $"status {(int)status}" : error.GetType().Name;
        }

        var state = found is null ? State.Failed : found.SigningKeys.Count == 0 ? State.Empty : State.Good;
        lock (_door)
        {
            _reading = null;
            _failedAt = found is null ? clock.GetTimestamp() : null;
            if (found is not null)
            {
                // An empty list too: then Neon says that no key is good.
                (_list, _readAt) = (found, askedAt);
            }

            // Once for each state, until it changes.
            if (_logged == state)
            {
                return;
            }

            _logged = state;
        }

        switch (state)
        {
            case State.Good:
                logger.LogInformation("Neon's key list can be read again.");
                break;
            case State.Empty:
                logger.LogWarning("Neon's key list has no key that can be used, so nobody is signed in until it has one.");
                break;
            default:
                logger.LogWarning("Neon's key list could not be read ({Reason}). An earlier list works for 2 hours after it was read.", reason);
                break;
        }
    }

    /// <summary>What the newest answer was. The first is where a server starts, so a first good list is not logged.</summary>
    private enum State
    {
        Good,
        Empty,
        Failed
    }

    private static OpenIdConnectConfiguration ReadKeys(string text)
    {
        using (var json = JsonDocument.Parse(text))
        {
            // Microsoft's class reads any other JSON as a list with no keys, which would sign everybody out.
            if (json.RootElement.ValueKind != JsonValueKind.Object
                || !json.RootElement.TryGetProperty("keys", out var keys) || keys.ValueKind != JsonValueKind.Array)
            {
                throw new JsonException("This is not a key list.");
            }
        }

        var found = new OpenIdConnectConfiguration();
        foreach (var entry in new JsonWebKeySet(text).Keys)
        {
            if (Ed25519Key.TryRead(entry, out var key))
            {
                found.SigningKeys.Add(key);
            }
        }

        return found;
    }

    private async Task<string> FetchAsync()
    {
        using var client = clients.CreateClient(SignIn.KeyListClient);
        using var answer = await client.GetAsync(address);
        // A redirect is a failure too, because the client follows none.
        return answer.StatusCode == HttpStatusCode.OK
            ? await answer.Content.ReadAsStringAsync()
            : throw new HttpRequestException("The key list was not given.", inner: null, answer.StatusCode);
    }
}

/// <summary>
/// One Ed25519 public key, in the shape that Microsoft's token library asks for. The library reads the token, and this
/// answers one question with NSec: did this key sign these bytes? .NET 11 and the library cannot
/// (https://github.com/dotnet/runtime/issues/63174). To change the package or the kind of signature, change this class.
/// </summary>
public sealed class Ed25519Key : AsymmetricSecurityKey
{
    /// <summary>The name of the signature in a token (RFC 8037).</summary>
    public const string Algorithm = "EdDSA";

    private readonly PublicKey _key;

    private Ed25519Key(PublicKey key, string keyId)
    {
        _key = key;
        KeyId = keyId;
        CryptoProviderFactory = new CryptoProviderFactory { CustomCryptoProvider = new Provider(), CacheSignatureProviders = false };
    }

    public override int KeySize => 256;

    public override PrivateKeyStatus PrivateKeyStatus => PrivateKeyStatus.DoesNotExist;

    [Obsolete("The library replaced it with PrivateKeyStatus.")]
    public override bool HasPrivateKey => false;

    /// <summary>False for every other kind of key, and for one that cannot be read, so that it does not spoil the list.</summary>
    public static bool TryRead(JsonWebKey entry, [NotNullWhen(true)] out Ed25519Key? key)
    {
        ArgumentNullException.ThrowIfNull(entry);
        key = null;
        if (entry is not { Kty: "OKP", Crv: "Ed25519", Kid.Length: > 0, X.Length: > 0 }
            || entry.Use is not (null or "sig") || entry.Alg is not (null or Algorithm))
        {
            return false;
        }

        try
        {
            if (PublicKey.TryImport(
                SignatureAlgorithm.Ed25519, Base64UrlEncoder.DecodeBytes(entry.X), KeyBlobFormat.RawPublicKey, out var read)
                && read is not null)
            {
                key = new Ed25519Key(read, entry.Kid);
            }
        }
        catch (FormatException)
        {
            // Not base64url.
        }

        return key is not null;
    }

    public bool HasSigned(ReadOnlySpan<byte> data, ReadOnlySpan<byte> signature) =>
        SignatureAlgorithm.Ed25519.Verify(_key, data, signature);

    private sealed class Provider : ICryptoProvider
    {
        public bool IsSupportedAlgorithm(string algorithm, params object[] args) =>
            algorithm == Algorithm && args is [Ed25519Key, ..];

        public object Create(string algorithm, params object[] args) => new Check((Ed25519Key)args[0]);

        public void Release(object cryptoInstance) => (cryptoInstance as IDisposable)?.Dispose();
    }

    private sealed class Check(Ed25519Key key) : SignatureProvider(key, Ed25519Key.Algorithm)
    {
        public override byte[] Sign(byte[] input) => throw new NotSupportedException();

        public override bool Verify(byte[] input, byte[] signature) => key.HasSigned(input, signature);

        public override bool Verify(
            byte[] input, int inputOffset, int inputLength, byte[] signature, int signatureOffset, int signatureLength) =>
            key.HasSigned(input.AsSpan(inputOffset, inputLength), signature.AsSpan(signatureOffset, signatureLength));

        protected override void Dispose(bool disposing)
        {
        }
    }
}
