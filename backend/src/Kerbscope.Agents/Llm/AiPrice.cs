namespace Kerbscope.Agents.Llm;

/// <summary>
/// Dollars for a million tokens, seen on 27 December 2026:
/// https://platform.claude.com/docs/en/about-claude/pricing
/// The embeddings on 1 January 2027, and OpenAI's two models on trial (#674) on 2 January 2027:
/// https://developers.openai.com/api/docs/pricing
/// </summary>
public sealed record AiPrice(decimal DollarsIn, decimal DollarsOut)
{
    /// <summary>Haiku 5.5 costs five times as much for a longer prompt, so no call may be longer.</summary>
    public const int MostTokensIn = 100_000;

    private static readonly Dictionary<string, AiPrice> Prices = new(StringComparer.Ordinal)
    {
        ["claude-haiku-4-5-20251001"] = new(1m, 5m),
        ["claude-haiku-4-5"] = new(1m, 5m),
        ["claude-haiku-5-5"] = new(0.10m, 0.50m),
        // On trial only. Text that OpenAI keeps for the next call costs 1.25 times the plain price, so all of it is counted so.
        ["gpt-6-luna"] = new(0.125m, 0.50m),
        ["gpt-6.1-terra"] = new(1.25m, 5m),
        [EmbeddingOptions.Model] = new(0.13m, 0m)
    };

    public static AiPrice For(string model) => Prices.TryGetValue(model, out var price)
        ? price
        : throw new InvalidOperationException(
            $"There is no price for the AI model '{model}', so its cost cannot be counted. Add the price to AiPrice.cs.");

    public decimal Pounds(long tokensIn, long tokensOut, decimal dollarsPerPound) =>
        ((tokensIn * DollarsIn) + (tokensOut * DollarsOut)) / 1_000_000m / dollarsPerPound;
}
