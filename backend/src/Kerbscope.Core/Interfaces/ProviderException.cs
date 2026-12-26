namespace Kerbscope.Core.Interfaces;

public enum ProviderFailure
{
    /// <summary>The provider refused the registration number, for example because it is mistyped.</summary>
    InvalidRegistration,

    /// <summary>The provider told us to slow down.</summary>
    RateLimited,

    /// <summary>Too many people are waiting for this provider in Kerbscope, so this request was not sent.</summary>
    Busy,

    /// <summary>The provider refused our own key or sign-in, so waiting does not help.</summary>
    AccessRefused,

    /// <summary>The provider did not answer, answered with an error, or sent something unreadable.</summary>
    Unavailable
}

/// <summary>
/// DVLA or DVSA could not answer. The message is safe to show to people and never holds the
/// registration number, because DVSA puts it in the address of the request.
/// </summary>
public sealed class ProviderException(string provider, ProviderFailure failure, TimeSpan? retryAfter = null)
    : Exception(Describe(provider, failure))
{
    public string Provider { get; } = provider;

    public ProviderFailure Failure { get; } = failure;

    public TimeSpan? RetryAfter { get; } = retryAfter;

    private static string Describe(string provider, ProviderFailure failure) => failure switch
    {
        ProviderFailure.InvalidRegistration => $"{provider} did not accept that registration number. Check it and try again.",
        ProviderFailure.RateLimited => $"{provider} is getting too many requests. Wait a minute, then try again.",
        ProviderFailure.Busy => "Many people are checking cars right now. Wait a few seconds, then try again.",
        ProviderFailure.AccessRefused => $"Kerbscope cannot get records from {provider} at the moment. The fault is ours to fix. Try again later.",
        _ => $"{provider} is not answering at the moment. Try again in a few minutes."
    };
}
