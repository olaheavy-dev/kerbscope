using System.Runtime.CompilerServices;
using System.Text;
using Kerbscope.Core.Verifiers;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// Counts the cost of every AI call, and makes none when the daily limit has no room for it (#280). With
/// <paramref name="records"/>, it also writes one record for each call (#267).
/// </summary>
public sealed class MeteredChatClient(
    IChatClient innerClient,
    AiDailyLimit dailyLimit,
    LlmOptions llmOptions,
    TimeProvider timeProvider,
    ILogger<MeteredChatClient> logger,
    IPaidQuestionCount? visitorCount = null,
    AiCallRecords? records = null) : DelegatingChatClient(innerClient)
{
    /// <summary>For the words that the AI service adds to a request, such as its rules for JSON answers.</summary>
    private const int ExtraTokensIn = 1_000;

    public override Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        CancellationToken cancellationToken = default) =>
        GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

    public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        IReadOnlyList<ChatMessage> sent = [.. messages];
        var model = string.IsNullOrWhiteSpace(options?.ModelId) ? llmOptions.Model : options.ModelId;
        var price = AiPrice.For(model);
        var mostIn = MostTokensIn(sent, options);
        if (mostIn > AiPrice.MostTokensIn)
        {
            throw new InvalidOperationException("The text for the AI is too long.");
        }

        var mostOut = options?.MaxOutputTokens ?? llmOptions.MaxOutputTokens;
        var step = options?.AdditionalProperties?.GetValueOrDefault(AiStep.Property) as AiStep;
        var person = options?.AdditionalProperties?.GetValueOrDefault(AiStep.PersonTokenProperty) as CancellationToken?;
        AiHold hold;
        try
        {
            hold = await HoldAsync(price.Pounds(mostIn, mostOut, llmOptions.DollarsPerPound), cancellationToken);
        }
        catch (Exception error)
        {
            // No call was made. One visitor could else cause thousands of records in a day.
            var stopped = ResultOf(error, person);
            if (records?.IsFirstToday(stopped, JevVerifiers.GetUkToday(timeProvider)) == true)
            {
                Record(step, model, null, 0m, timeProvider.GetUtcNow(), TimeSpan.Zero, stopped);
            }

            throw;
        }

        var startedAt = timeProvider.GetUtcNow();
        var started = timeProvider.GetTimestamp();
        UsageDetails? usage = null;
        var wasRefused = false;
        // Stays when the caller stops reading before the end.
        var result = AiResult.Cancelled;
        try
        {
            await using var updates = base.GetStreamingResponseAsync(sent, options, cancellationToken)
                .GetAsyncEnumerator(cancellationToken);
            while (true)
            {
                try
                {
                    if (!await updates.MoveNextAsync())
                    {
                        result = AiResult.Answered;
                        break;
                    }
                }
                catch (Exception error)
                {
                    wasRefused = error is HttpRequestException unanswered && NothingToPay(unanswered);
                    result = ResultOf(error, person);
                    throw;
                }

                usage = updates.Current.Contents.OfType<UsageContent>().LastOrDefault()?.Details ?? usage;
                yield return updates.Current;
            }
        }
        finally
        {
            var time = timeProvider.GetElapsedTime(started);
            // A call that stopped early gives no count, so the most that it can cost stays.
            var pounds = wasRefused
                ? 0m
                : usage is { InputTokenCount: { } tokensIn, OutputTokenCount: { } tokensOut }
                    ? price.Pounds(tokensIn, tokensOut, llmOptions.DollarsPerPound)
                    : hold.Pounds;
            await dailyLimit.SettleAsync(hold, pounds);
            Record(step, model, usage, pounds, startedAt, time, result);

            if (logger.IsEnabled(LogLevel.Information))
            {
                logger.LogInformation(
                    "AI call: {Model}, {TokensIn} tokens in, {TokensOut} out, £{Pounds:0.000000}, {Milliseconds:0} ms, counted {IsCounted}.",
                    model,
                    usage?.InputTokenCount,
                    usage?.OutputTokenCount,
                    pounds,
                    timeProvider.GetElapsedTime(started).TotalMilliseconds,
                    usage is not null || wasRefused);
            }
        }
    }

    private void Record(
        AiStep? step, string model, UsageDetails? usage, decimal pounds, DateTimeOffset startedAt, TimeSpan time,
        AiResult result)
    {
        records?.Record(new AiCall(
            step, model, usage?.InputTokenCount, usage?.OutputTokenCount, pounds, pounds * llmOptions.DollarsPerPound,
            startedAt, time, result));
    }

    /// <summary>Only the kind of an error is read, never its words.</summary>
    private static AiResult ResultOf(Exception error, CancellationToken? person) => error switch
    {
        AiLimitReachedException limit => limit.Stop switch
        {
            AiStop.Visitor => AiResult.VisitorLimit,
            AiStop.Busy => AiResult.Busy,
            _ => AiResult.DailyLimit
        },
        // Without the person's token, the two cannot be told apart.
        OperationCanceledException => person is { IsCancellationRequested: false } ? AiResult.TimedOut : AiResult.Cancelled,
        _ => error.Data[AnthropicChatClient.StopReasonKey] switch
        {
            "refusal" => AiResult.Refused,
            string => AiResult.StoppedEarly,
            _ => AiResult.Failed
        }
    };

    /// <summary>
    /// A visitor at today's limit (#62) is treated as the money limit is: no call, and the same fallback. The
    /// visitor's place is taken first, and given back when there is no money for the call.
    /// </summary>
    private async Task<AiHold> HoldAsync(decimal pounds, CancellationToken ct)
    {
        var wasCounted = visitorCount?.IsCounted ?? false;
        if (visitorCount?.TryCount() == false)
        {
            throw new AiLimitReachedException(AiStop.Visitor);
        }

        var isHeld = false;
        try
        {
            var hold = await dailyLimit.HoldAsync(pounds, ct);
            isHeld = true;
            return hold;
        }
        finally
        {
            if (!isHeld && !wasCounted)
            {
                visitorCount?.Uncount();
            }
        }
    }

    /// <summary>The service answered with an error in place of a reply, or the question never reached it.</summary>
    private static bool NothingToPay(HttpRequestException error) => error.StatusCode is not null || error.HttpRequestError is
        HttpRequestError.NameResolutionError or HttpRequestError.ConnectionError or HttpRequestError.SecureConnectionError;

    /// <summary>A token is never less than one byte of text, so this is always too high and never too low.</summary>
    private static int MostTokensIn(IReadOnlyList<ChatMessage> messages, ChatOptions? options)
    {
        var schema = options?.ResponseFormat is ChatResponseFormatJson { Schema: { } json } ? json.GetRawText() : string.Empty;
        return ExtraTokensIn + Encoding.UTF8.GetByteCount(schema) + Encoding.UTF8.GetByteCount(options?.Instructions ?? string.Empty)
            + messages.Sum(message => Encoding.UTF8.GetByteCount(message.Text));
    }
}
