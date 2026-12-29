using Microsoft.AspNetCore.Mvc;

namespace Kerbscope.Api;

/// <summary>
/// The most bytes that a call can send, so that no call fills the memory (#388). Past it the server answers 413,
/// and never holds the rest. A letter in JSON takes 6 bytes at most, written as "\u00E9".
/// </summary>
internal static class BodyLimits
{
    /// <summary>
    /// For every endpoint without a limit of its own. The largest call from our pages is a question: 1,000 letters
    /// (ValidateMessage) are 6,000 bytes, and its other fields are under 500. A question can also carry QuoteItems
    /// and History, which no page sends. About 9 KB is left for them: 30 quote lines of 200 plain letters, but
    /// not the largest quote. A page that starts to send them needs a larger limit here.
    /// </summary>
    private const int MostBytes = 16 * 1024;

    /// <summary>50 lines of 200 letters (QuoteCheck.cs), and at most 100 bytes for the rest of a line: 65,000 bytes.</summary>
    private const int MostQuoteBytes = 64 * 1024;

    public static RequestSizeLimitAttribute Quote { get; } = new(MostQuoteBytes);

    public static void AddBodyLimit(this WebApplicationBuilder builder) =>
        builder.WebHost.ConfigureKestrel(server => server.Limits.MaxRequestBodySize = MostBytes);
}
