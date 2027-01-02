using System.Runtime.CompilerServices;
using Anthropic;
using Anthropic.Core;
using Anthropic.Exceptions;
using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// Anthropic's own package, for an agent with tools (#674), which <see cref="AnthropicChatClient"/> cannot send. It fails in
/// the way that <see cref="MeteredChatClient"/> and the harness know, and it never sends a call again by itself, because the
/// daily limit would not see the second one.
/// </summary>
public sealed class AnthropicToolClient(HttpClient httpClient, LlmOptions llm) : DelegatingChatClient(ClientFor(httpClient, llm))
{
    private static IChatClient ClientFor(HttpClient httpClient, LlmOptions llm) => new AnthropicClient(new ClientOptions
    {
        HttpClient = httpClient,
        BaseUrl = llm.BaseUrl.TrimEnd('/'),
        ApiKey = llm.ApiKey,
        MaxRetries = 0,
        // Its traces could hold the question.
        OpenTelemetry = false
    }).AsIChatClient(llm.Model, llm.MaxOutputTokens);

    public override Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
        GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

    public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages, ChatOptions? options = null, [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        ChatFinishReason? finish = null;
        await using var updates = base.GetStreamingResponseAsync(messages, options, cancellationToken).GetAsyncEnumerator(cancellationToken);
        while (true)
        {
            try
            {
                if (!await updates.MoveNextAsync())
                {
                    break;
                }
            }
            catch (AnthropicException error)
            {
                throw Ours(error);
            }

            finish = updates.Current.FinishReason ?? finish;
            yield return updates.Current;
        }

        // After the count of tokens, because a reply that ended badly is still paid for.
        if (finish is null)
        {
            // The connection broke. The model did not stop, so this has no stop reason.
            throw new InvalidOperationException("Anthropic's stream ended before the reply did.");
        }

        if (finish != ChatFinishReason.Stop && finish != ChatFinishReason.ToolCalls)
        {
            var reason = finish == ChatFinishReason.ContentFilter ? "refusal"
                : finish == ChatFinishReason.Length ? "max_tokens"
                : finish.Value.Value;
            var error = new InvalidOperationException($"Anthropic generation did not finish cleanly (stop_reason={reason}).");
            error.Data[AnthropicChatClient.StopReasonKey] = reason;
            throw error;
        }
    }

    /// <summary>Only the kind and the status. The service's own words can repeat what we sent.</summary>
    private static Exception Ours(AnthropicException error) => error switch
    {
        AnthropicApiException refused => new HttpRequestException("Anthropic answered with an error.", null, refused.StatusCode),
        AnthropicIOException when error.InnerException is HttpRequestException lost =>
            new HttpRequestException(lost.HttpRequestError, "The connection to Anthropic failed."),
        _ => new InvalidOperationException($"Anthropic's reply could not be read ({error.GetType().Name}).")
    };
}
