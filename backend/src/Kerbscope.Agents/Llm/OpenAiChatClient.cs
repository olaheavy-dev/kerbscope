using System.ClientModel;
using System.ClientModel.Primitives;
using System.Runtime.CompilerServices;
using Microsoft.Extensions.AI;
using OpenAI;
using OpenAI.Chat;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// One of OpenAI's chat models (#674). It gets what Claude gets: the same words and the same form of reply, with low effort unless
/// the caller says more. It fails in the way that <see cref="MeteredChatClient"/> knows, and never sends a call twice by itself.
/// </summary>
public sealed class OpenAiChatClient(string apiKey, string model, HttpClient http, ReasoningEffort effort = ReasoningEffort.Low, Uri? address = null)
    : DelegatingChatClient(ClientFor(apiKey, model, http, address))
{
    private static IChatClient ClientFor(string apiKey, string model, HttpClient http, Uri? address) => new ChatClient(model, new ApiKeyCredential(apiKey), new OpenAIClientOptions
    {
        Endpoint = address,
        Transport = new HttpClientPipelineTransport(http),
        RetryPolicy = new ClientRetryPolicy(maxRetries: 0)
    }).AsIChatClient();

    public override Task<ChatResponse> GetResponseAsync(
        IEnumerable<Microsoft.Extensions.AI.ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default) =>
        GetStreamingResponseAsync(messages, options, cancellationToken).ToChatResponseAsync(cancellationToken);

    public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<Microsoft.Extensions.AI.ChatMessage> messages, ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        var sent = options?.Clone() ?? new();
        sent.Reasoning = new() { Effort = effort };
        // "strict" makes OpenAI keep to the form, as Anthropic does. The other two are for our own client and counter.
        sent.AdditionalProperties = new() { ["strict"] = true };
        // Without it, a setting of the account decides if OpenAI keeps the question.
        sent.RawRepresentationFactory = _ => new ChatCompletionOptions { StoredOutputEnabled = false };

        Microsoft.Extensions.AI.ChatFinishReason? finish = null;
        var refused = false;
        await using var updates = base.GetStreamingResponseAsync(messages, sent, cancellationToken).GetAsyncEnumerator(cancellationToken);
        while (true)
        {
            try
            {
                if (!await updates.MoveNextAsync())
                {
                    break;
                }
            }
            catch (ClientResultException error) when (error is { Status: 0, InnerException: HttpRequestException lost })
            {
                // Nobody was reached, so nothing is to pay. The counter reads this kind, or an outage would use up the day's limit.
                throw new HttpRequestException(lost.HttpRequestError, "OpenAI could not be reached.");
            }
            catch (ClientResultException error)
            {
                throw new HttpRequestException("OpenAI answered with an error.", null, error.Status == 0 ? null : (System.Net.HttpStatusCode)error.Status);
            }

            finish = updates.Current.FinishReason ?? finish;
            // The package leaves a refusal out of its contents, and the finish is still "stop".
            refused |= updates.Current.RawRepresentation is StreamingChatCompletionUpdate { RefusalUpdate.Length: > 0 };
            yield return updates.Current;
        }

        if (finish is null)
        {
            // The connection broke. The model did not stop, so this has no stop reason.
            throw new InvalidOperationException("OpenAI's stream ended before the reply did.");
        }

        var stop = refused ? "refusal" : finish.Value.Value;
        if (refused || finish != Microsoft.Extensions.AI.ChatFinishReason.Stop)
        {
            var error = new InvalidOperationException($"OpenAI's reply stopped early ({stop}).");
            error.Data[AnthropicChatClient.StopReasonKey] = stop;
            throw error;
        }
    }
}
