using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Llm;

/// <summary>
/// Configuration for the live LLM provider (bound from the <c>Llm</c> config section), which
/// chooses the specialist and which checked facts an answer shows. It writes no text that users see.
/// Without an <see cref="ApiKey"/>, the person chooses what they need and answers show every checked fact.
/// </summary>
public sealed class LlmOptions
{
    public const string SectionName = "Llm";

    public string Provider { get; set; } = "Anthropic";
    public string BaseUrl { get; set; } = "https://api.anthropic.com";
    public string ApiKey { get; set; } = string.Empty;
    public string Model { get; set; } = "claude-haiku-4-5-20251001";
    /// <summary>Chooses which specialist answers. It must support the effort setting: Haiku 4.5 does not.</summary>
    public string RoutingModel { get; set; } = "claude-haiku-5-5";
    public string AnthropicVersion { get; set; } = "2023-06-01";
    public int MaxOutputTokens { get; set; } = 1024;
    public float Temperature { get; set; } = 0.2f;

    /// <summary>The most that the AI may cost in one UK day, for everybody together, before any VAT. The owner chose £1 (#280).</summary>
    public decimal DailyLimitPounds { get; set; } = 1.00m;

    /// <summary>HMRC's rate for December 2026. AI prices are in dollars.</summary>
    public decimal DollarsPerPound { get; set; } = 1.3158m;

    /// <summary>
    /// The settings for the call that chooses which facts to show. Haiku 5.5 takes no temperature, and its thinking,
    /// on by default, is paid as output and counts towards the limit on tokens out, so it gets low effort and more room:
    /// https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide
    /// </summary>
    public ChatOptions FactOptionsFor(string model) => model == "claude-haiku-5-5"
        ? new()
        {
            ModelId = model,
            MaxOutputTokens = 1_000,
            AdditionalProperties = new() { [AnthropicChatClient.EffortProperty] = "low" }
        }
        : new() { ModelId = model, MaxOutputTokens = 256, Temperature = Temperature };

    /// <summary>Stops a server that could not count what the AI costs.</summary>
    public void Validate()
    {
        if (DailyLimitPounds < 0)
        {
            throw new InvalidOperationException("Llm:DailyLimitPounds must be 0 or more.");
        }

        if (DollarsPerPound <= 0)
        {
            throw new InvalidOperationException("Llm:DollarsPerPound must be more than 0.");
        }

        if (MaxOutputTokens <= 0)
        {
            throw new InvalidOperationException("Llm:MaxOutputTokens must be more than 0.");
        }

        _ = AiPrice.For(Model);
        _ = AiPrice.For(RoutingModel);
    }

    public bool IsAnthropicConfigured =>
        string.Equals(Provider, "Anthropic", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !ApiKey.StartsWith("replace-with-", StringComparison.OrdinalIgnoreCase);
}
