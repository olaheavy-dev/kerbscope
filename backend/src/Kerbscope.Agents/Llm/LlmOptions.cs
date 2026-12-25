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

    public bool IsAnthropicConfigured =>
        string.Equals(Provider, "Anthropic", StringComparison.OrdinalIgnoreCase) &&
        !string.IsNullOrWhiteSpace(ApiKey) &&
        !ApiKey.StartsWith("replace-with-", StringComparison.OrdinalIgnoreCase);
}
