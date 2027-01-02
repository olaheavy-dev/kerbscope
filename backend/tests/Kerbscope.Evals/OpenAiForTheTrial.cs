using System.ClientModel;
using System.ClientModel.Primitives;
using System.Runtime.CompilerServices;
using Kerbscope.Agents.Llm;
using Microsoft.Extensions.AI;
using OpenAI;
using OpenAI.Chat;

namespace Kerbscope.Evals;

/// <summary>
/// One of OpenAI's models in the trial (#674). The app does not use it. It gets what Claude gets: the same words, the same form
/// of reply and low effort. It fails in the way that <see cref="MeteredChatClient"/> knows, and never sends a call twice by itself.
/// </summary>
public sealed class OpenAiForTheTrial(string apiKey, string model, HttpClient http) : DelegatingChatClient(ClientFor(apiKey, model, http))
{
    private static IChatClient ClientFor(string apiKey, string model, HttpClient http) => new ChatClient(model, new ApiKeyCredential(apiKey), new OpenAIClientOptions
    {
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
        sent.Reasoning = new() { Effort = ReasoningEffort.Low };
        // "strict" makes OpenAI keep to the form, as Anthropic does. The other two are for our own client and counter.
        sent.AdditionalProperties = new() { ["strict"] = true };
        // Without it, a setting of the account decides if OpenAI keeps the question.
        sent.RawRepresentationFactory = _ => new ChatCompletionOptions { StoredOutputEnabled = false };

        Microsoft.Extensions.AI.ChatFinishReason? finish = null;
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
            catch (ClientResultException error)
            {
                throw new HttpRequestException("OpenAI answered with an error.", null, error.Status == 0 ? null : (System.Net.HttpStatusCode)error.Status);
            }

            finish = updates.Current.FinishReason ?? finish;
            yield return updates.Current;
        }

        if (finish != Microsoft.Extensions.AI.ChatFinishReason.Stop)
        {
            var error = new InvalidOperationException($"OpenAI's reply stopped early ({finish?.Value ?? "none"}).");
            error.Data[AnthropicChatClient.StopReasonKey] = finish?.Value ?? "none";
            throw error;
        }
    }
}
