using System.Net.Http.Headers;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// Lightweight <see cref="IChatClient"/> implementation targeting the Anthropic Messages API
/// (<c>POST /v1/messages</c>) with native SSE token streaming for Claude models such as Haiku.
/// </summary>
public sealed class AnthropicChatClient(HttpClient httpClient, LlmOptions llmOptions) : IChatClient
{
    /// <summary>Set in <see cref="ChatOptions.AdditionalProperties"/>: how much the model thinks.</summary>
    public const string EffortProperty = "effort";

    /// <summary>In <see cref="Exception.Data"/>: why the model stopped before the end of its reply.</summary>
    public const string StopReasonKey = "stop_reason";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly ChatClientMetadata _metadata = new(
        providerName: "Anthropic",
        providerUri: Uri.TryCreate(llmOptions.BaseUrl, UriKind.Absolute, out var uri) ? uri : null,
        defaultModelId: llmOptions.Model);

    public async Task<ChatResponse> GetResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        var sb = new StringBuilder();
        string? modelId = options?.ModelId ?? llmOptions.Model;

        await foreach (var update in GetStreamingResponseAsync(messages, options, cancellationToken))
        {
            if (!string.IsNullOrEmpty(update.Text))
            {
                sb.Append(update.Text);
            }

            if (!string.IsNullOrWhiteSpace(update.ModelId))
            {
                modelId = update.ModelId;
            }
        }

        return new ChatResponse(new ChatMessage(ChatRole.Assistant, sb.ToString()))
        {
            ModelId = modelId
        };
    }

    public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
        IEnumerable<ChatMessage> messages,
        ChatOptions? options = null,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(messages);

        var modelId = string.IsNullOrWhiteSpace(options?.ModelId) ? llmOptions.Model : options.ModelId!;
        var maxTokens = options?.MaxOutputTokens ?? llmOptions.MaxOutputTokens;
        // Newer models reject a temperature, so a caller that passes options without one sends none.
        var temperature = options is null ? llmOptions.Temperature : options.Temperature;

        var systemParts = new List<string>();
        if (!string.IsNullOrWhiteSpace(options?.Instructions))
        {
            systemParts.Add(options.Instructions.Trim());
        }

        var wireMessages = new List<object>();

        foreach (var message in messages)
        {
            var text = message.Text?.Trim();
            if (string.IsNullOrEmpty(text))
            {
                continue;
            }

            if (message.Role == ChatRole.System)
            {
                systemParts.Add(text);
            }
            else if (message.Role == ChatRole.Assistant)
            {
                wireMessages.Add(new { role = "assistant", content = text });
            }
            else
            {
                wireMessages.Add(new { role = "user", content = text });
            }
        }

        if (wireMessages.Count == 0)
        {
            wireMessages.Add(new { role = "user", content = "Summarise the verified evidence." });
        }

        var payload = new Dictionary<string, object?>
        {
            ["model"] = modelId,
            ["max_tokens"] = maxTokens,
            ["stream"] = true,
            ["messages"] = wireMessages
        };

        if (temperature is not null)
        {
            payload["temperature"] = temperature;
        }

        if (systemParts.Count > 0)
        {
            payload["system"] = string.Join("\n\n", systemParts);
        }

        // Structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
        var outputConfig = new Dictionary<string, object?>();
        if (options?.ResponseFormat is ChatResponseFormatJson { Schema: { } schema })
        {
            outputConfig["format"] = new { type = "json_schema", schema };
        }

        if (options?.AdditionalProperties?.TryGetValue(EffortProperty, out var effort) == true)
        {
            outputConfig["effort"] = effort;
        }

        if (outputConfig.Count > 0)
        {
            payload["output_config"] = outputConfig;
        }

        using var request = new HttpRequestMessage(HttpMethod.Post, BuildMessagesUri(llmOptions.BaseUrl));
        request.Headers.Add("x-api-key", llmOptions.ApiKey);
        request.Headers.Add("anthropic-version", llmOptions.AnthropicVersion);
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        request.Content = new StringContent(
            JsonSerializer.Serialize(payload, JsonOptions),
            Encoding.UTF8,
            "application/json");

        using var response = await httpClient.SendAsync(
            request,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken);

        response.EnsureSuccessStatusCode();

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var reader = new StreamReader(stream, Encoding.UTF8);
        var completed = false;
        string? stopReason = null;
        long? tokensIn = null;
        long? tokensOut = null;

        while (await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            if (string.IsNullOrWhiteSpace(line) || !line.StartsWith("data:", StringComparison.Ordinal))
            {
                continue;
            }

            var json = line["data:".Length..].Trim();
            if (string.IsNullOrEmpty(json))
            {
                continue;
            }

            if (string.Equals(json, "[DONE]", StringComparison.Ordinal))
            {
                completed = true;
                break;
            }

            var frame = ParseSseFrame(json);
            if (frame.IsError)
            {
                throw new InvalidOperationException($"Anthropic stream returned an error event: {frame.ErrorMessage}");
            }

            tokensIn = frame.TokensIn ?? tokensIn;
            tokensOut = frame.TokensOut ?? tokensOut;

            if (!string.IsNullOrWhiteSpace(frame.StopReason))
            {
                stopReason = frame.StopReason;
            }

            if (frame.IsMessageStop)
            {
                completed = true;
                break;
            }

            if (!string.IsNullOrEmpty(frame.TextDelta))
            {
                yield return new ChatResponseUpdate(ChatRole.Assistant, frame.TextDelta)
                {
                    ModelId = modelId
                };
            }
        }

        // Before the errors below: a reply that ended badly is still paid for.
        if (tokensIn is not null && tokensOut is not null)
        {
            yield return new ChatResponseUpdate(
                ChatRole.Assistant,
                [new UsageContent(new UsageDetails { InputTokenCount = tokensIn, OutputTokenCount = tokensOut })])
            {
                ModelId = modelId
            };
        }

        if (!completed)
        {
            throw new InvalidOperationException("Anthropic stream ended before message_stop.");
        }

        if (stopReason is not null &&
            !string.Equals(stopReason, "end_turn", StringComparison.Ordinal) &&
            !string.Equals(stopReason, "stop_sequence", StringComparison.Ordinal))
        {
            var error = new InvalidOperationException($"Anthropic generation did not finish cleanly (stop_reason={stopReason}).");
            error.Data[StopReasonKey] = stopReason;
            throw error;
        }
    }

    public object? GetService(Type serviceType, object? serviceKey = null)
    {
        ArgumentNullException.ThrowIfNull(serviceType);

        if (serviceKey is null && serviceType == typeof(ChatClientMetadata))
        {
            return _metadata;
        }

        if (serviceKey is null && serviceType.IsInstanceOfType(this))
        {
            return this;
        }

        return null;
    }

    public void Dispose()
    {
        // HttpClient lifetime is managed by ASP.NET Core DI / IHttpClientFactory.
    }

    private static Uri BuildMessagesUri(string baseUrl)
    {
        var trimmed = string.IsNullOrWhiteSpace(baseUrl)
            ? "https://api.anthropic.com"
            : baseUrl.TrimEnd('/');
        return new Uri($"{trimmed}/v1/messages", UriKind.Absolute);
    }

    /// <summary>
    /// Cached tokens count as plain ones. We do not ask for caching, so there are none. Storing text in the cache
    /// costs up to twice the plain price, so add those prices to <see cref="AiPrice"/> before anybody turns it on.
    /// </summary>
    private static long? ReadTokensIn(JsonElement usage) => ReadCount(usage, "input_tokens") is { } plain
        ? plain + (ReadCount(usage, "cache_creation_input_tokens") ?? 0) + (ReadCount(usage, "cache_read_input_tokens") ?? 0)
        : null;

    private static long? ReadCount(JsonElement usage, string name) =>
        usage.ValueKind == JsonValueKind.Object &&
        usage.TryGetProperty(name, out var count) &&
        count.ValueKind == JsonValueKind.Number &&
        count.TryGetInt64(out var value)
            ? value
            : null;

    internal readonly record struct SseFrame(
        string? TextDelta,
        bool IsMessageStop,
        bool IsError,
        string? ErrorMessage,
        string? StopReason = null,
        long? TokensIn = null,
        long? TokensOut = null);

    internal static SseFrame ParseSseFrame(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp))
            {
                return default;
            }

            var frameType = typeProp.GetString();
            if (string.Equals(frameType, "message_stop", StringComparison.Ordinal))
            {
                return new SseFrame(null, IsMessageStop: true, IsError: false, null);
            }

            if (string.Equals(frameType, "message_start", StringComparison.Ordinal) &&
                root.TryGetProperty("message", out var messageProp) &&
                messageProp.TryGetProperty("usage", out var startUsage))
            {
                // The output count here is only the start. The last message_delta has the total.
                return new SseFrame(null, IsMessageStop: false, IsError: false, null, TokensIn: ReadTokensIn(startUsage));
            }

            if (string.Equals(frameType, "message_delta", StringComparison.Ordinal))
            {
                var hasUsage = root.TryGetProperty("usage", out var usage);
                return new SseFrame(
                    null,
                    IsMessageStop: false,
                    IsError: false,
                    null,
                    root.TryGetProperty("delta", out var msgDeltaProp) &&
                    msgDeltaProp.TryGetProperty("stop_reason", out var stopReasonProp) &&
                    stopReasonProp.ValueKind == JsonValueKind.String
                        ? stopReasonProp.GetString()
                        : null,
                    TokensOut: hasUsage ? ReadCount(usage, "output_tokens") : null);
            }

            if (string.Equals(frameType, "error", StringComparison.Ordinal))
            {
                var errorMessage = "unknown upstream error";
                if (root.TryGetProperty("error", out var errProp) &&
                    errProp.TryGetProperty("message", out var msgProp) &&
                    !string.IsNullOrWhiteSpace(msgProp.GetString()))
                {
                    errorMessage = msgProp.GetString()!;
                    // The kind of error, such as overloaded_error: https://platform.claude.com/docs/en/api/errors
                    if (errProp.TryGetProperty("type", out var kindProp) && !string.IsNullOrWhiteSpace(kindProp.GetString()))
                    {
                        errorMessage = $"{kindProp.GetString()}: {errorMessage}";
                    }
                }

                return new SseFrame(null, IsMessageStop: false, IsError: true, errorMessage);
            }

            if (string.Equals(frameType, "content_block_delta", StringComparison.Ordinal) &&
                root.TryGetProperty("delta", out var deltaProp) &&
                deltaProp.TryGetProperty("type", out var deltaTypeProp) &&
                string.Equals(deltaTypeProp.GetString(), "text_delta", StringComparison.Ordinal) &&
                deltaProp.TryGetProperty("text", out var textProp))
            {
                var value = textProp.GetString();
                if (!string.IsNullOrEmpty(value))
                {
                    return new SseFrame(value, IsMessageStop: false, IsError: false, null);
                }
            }
        }
        catch (JsonException)
        {
            // Ignore malformed SSE fragments gracefully.
        }

        return default;
    }
}
