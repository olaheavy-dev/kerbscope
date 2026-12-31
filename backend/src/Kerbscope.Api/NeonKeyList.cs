using System.Diagnostics.CodeAnalysis;
using System.Net;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using NSec.Cryptography;

namespace Kerbscope.Api;

/// <summary>
/// Reads Neon's list of public keys. Neon has no OpenID discovery page, only the list. Microsoft's
/// <see cref="ConfigurationManager{T}"/> keeps it and decides when to ask again, but before the first success it would ask
/// once for each visitor, one after the other. So a failure is remembered here for a moment.
/// </summary>
internal sealed class NeonKeyList(IHttpClientFactory clients, TimeProvider clock, ILogger<NeonKeyList> logger)
    : IConfigurationRetriever<OpenIdConnectConfiguration>, IDocumentRetriever
{
    private static readonly TimeSpan PauseAfterFailure = TimeSpan.FromSeconds(5);

    private long _quietUntil;
    private int _isFailing;

    public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(
        string address, IDocumentRetriever retriever, CancellationToken cancel)
    {
        if (clock.GetUtcNow().UtcTicks < Volatile.Read(ref _quietUntil))
        {
            throw new InvalidOperationException("The key list could not be read a moment ago.");
        }

        try
        {
            var found = new OpenIdConnectConfiguration();
            foreach (var entry in new JsonWebKeySet(await retriever.GetDocumentAsync(address, cancel)).Keys)
            {
                if (Ed25519Key.TryRead(entry, out var key))
                {
                    found.SigningKeys.Add(key);
                }
            }

            if (found.SigningKeys.Count == 0)
            {
                throw new InvalidOperationException("The key list has no key that can be used.");
            }

            if (Interlocked.Exchange(ref _isFailing, 0) == 1)
            {
                logger.LogInformation("Neon's key list can be read again.");
            }

            return found;
        }
        catch (Exception error)
        {
            Volatile.Write(ref _quietUntil, (clock.GetUtcNow() + PauseAfterFailure).UtcTicks);
            // Once, until it works again. Only the status or the kind of error, and not its text.
            if (Interlocked.Exchange(ref _isFailing, 1) == 0)
            {
                logger.LogWarning(
                    "Neon's key list could not be read ({Reason}). Saved cars work only with keys that were read earlier.",
                    error is HttpRequestException { StatusCode: { } status } ? $"status {(int)status}" : error.GetType().Name);
            }

            throw;
        }
    }

    public async Task<string> GetDocumentAsync(string address, CancellationToken cancel)
    {
        using var client = clients.CreateClient(SignIn.KeyListClient);
        using var answer = await client.GetAsync(address, cancel);
        // A redirect is a failure too, because the client follows none.
        return answer.StatusCode == HttpStatusCode.OK
            ? await answer.Content.ReadAsStringAsync(cancel)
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
