using System.Text.Json;

namespace Kerbscope.Infrastructure.Rag;

/// <summary>A question that must find its passage before new passages show (#671). They are in backend/data/rag-seed/questions.json.</summary>
public sealed record FixedQuestion(string Question, string Section)
{
    /// <summary>An answer shows two passages at most.</summary>
    public const int Shown = 2;

    public static IReadOnlyList<FixedQuestion> Read(string passagesDirectory) =>
        JsonSerializer.Deserialize<List<FixedQuestion>>(File.ReadAllText(Path.Combine(passagesDirectory, "questions.json")), JsonSerializerOptions.Web) ?? [];
}
