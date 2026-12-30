using Microsoft.AspNetCore.Mvc;

namespace Kerbscope.Api;

/// <summary>
/// The most bytes that a call can send, so that no call fills the memory (#388). Past it the server answers 413,
/// and never holds the rest. A letter in JSON takes 6 bytes at most, written as "\u00E9".
/// </summary>
internal static class BodyLimits
{
    /// <summary>
    /// For every endpoint without a limit of its own. The largest of the other calls, a rating or a rights check, is
    /// far below this.
    /// </summary>
    private const int MostBytes = 16 * 1024;

    /// <summary>
    /// A question and three earlier ones (EarlierQuestions.cs) of 1,000 letters each are 24,000 bytes, and the other
    /// fields are under 2,000. A question can also carry QuoteItems, which no page sends: about 20 lines of 200 plain
    /// letters fit in what is left, but not the largest quote. A page that starts to send them needs a larger limit here.
    /// </summary>
    private const int MostQuestionBytes = 32 * 1024;

    public static RequestSizeLimitAttribute Question { get; } = new(MostQuestionBytes);

    /// <summary>50 lines of 200 letters (QuoteCheck.cs), and at most 100 bytes for the rest of a line: 65,000 bytes.</summary>
    private const int MostQuoteBytes = 64 * 1024;

    public static RequestSizeLimitAttribute Quote { get; } = new(MostQuoteBytes);

    /// <summary>
    /// A conversation to save. Answers have no fixed length, so fewer than SaveConversationRequest.MostAnswers can
    /// reach this limit, and the page must then send fewer in one call.
    /// </summary>
    private const int MostConversationBytes = 64 * 1024;

    public static RequestSizeLimitAttribute Conversation { get; } = new(MostConversationBytes);

    public static void AddBodyLimit(this WebApplicationBuilder builder) =>
        builder.WebHost.ConfigureKestrel(server => server.Limits.MaxRequestBodySize = MostBytes);
}
