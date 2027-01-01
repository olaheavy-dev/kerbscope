using System.Text.Json;
using Kerbscope.Core.Rag;

namespace Kerbscope.Evals;

/// <summary>A question for the comparison of today's search with a new one (#667).</summary>
/// <param name="Kind">
/// "rule" has an answer in our passages. "none" is about used cars, and no passage answers it. "unclear" names no subject
/// (#620). "follow" makes sense only after <paramref name="Earlier"/>. "recall" asks about a kind of fault in recall texts.
/// </param>
/// <param name="Expected">The passages that answer it, any one of them. Empty when none does.</param>
public sealed record RagQuestion(string Id, string Kind, string? Earlier, string Question, IReadOnlyList<string> Expected);

/// <summary>What a search did with one set of questions.</summary>
/// <param name="First">Questions with a right passage in first place.</param>
/// <param name="FirstTwo">Questions with a right passage in the first two, which is all that an answer shows.</param>
/// <param name="WrongShown">Questions that got passages, and not one of them right.</param>
public sealed record RagScore(int Total, int First, int FirstTwo, int WrongShown);

public static class RagQuestions
{
    public const string Tuning = "rag-tuning.json";

    /// <summary>Only for the final score. Nobody may change a search after reading what it got wrong here.</summary>
    public const string HeldBack = "rag-held-back.json";

    /// <summary>An answer shows two passages at most.</summary>
    public const int Shown = 2;

    public static IReadOnlyList<RagQuestion> Load(string fileName)
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Data", fileName);
        return JsonSerializer.Deserialize<List<RagQuestion>>(File.ReadAllText(path), JsonSerializerOptions.Web)
            ?? throw new InvalidOperationException($"{fileName} is empty.");
    }

    public static IReadOnlyList<RagDocumentChunk> Passages() =>
    [
        .. Directory
            .GetFiles(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"), "*.md", SearchOption.AllDirectories)
            .SelectMany(file => MarkdownRagChunker.ParseDocument(File.ReadAllText(file)))
    ];

    /// <param name="search">Returns the passages for a question, best first.</param>
    public static async Task<RagScore> ScoreAsync(
        IEnumerable<RagQuestion> questions,
        Func<RagQuestion, Task<IReadOnlyList<string>>> search)
    {
        int total = 0, first = 0, firstTwo = 0, wrongShown = 0;
        foreach (var question in questions)
        {
            var found = (await search(question)).Take(Shown).ToList();
            var right = found.Any(question.Expected.Contains);
            total++;
            first += found.Count > 0 && question.Expected.Contains(found[0]) ? 1 : 0;
            firstTwo += right ? 1 : 0;
            wrongShown += found.Count > 0 && !right ? 1 : 0;
        }

        return new(total, first, firstTwo, wrongShown);
    }
}
