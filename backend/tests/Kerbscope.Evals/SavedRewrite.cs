using System.Text.Json;

namespace Kerbscope.Evals;

/// <summary>What the real AI wrote for a follow-up in the paid run of 2 January 2027 (#673), for free tests.</summary>
/// <param name="WrongLink">The message that the AI linked, when that was wrong.</param>
public sealed record SavedRewrite(string Conversation, int Number, string Search, int? WrongLink = null)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static IReadOnlyList<SavedRewrite> Load() =>
        JsonSerializer.Deserialize<List<SavedRewrite>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "conversations", "rewrites-2027-01-02.json")), Json)
        ?? throw new InvalidOperationException("The saved texts are empty.");
}
