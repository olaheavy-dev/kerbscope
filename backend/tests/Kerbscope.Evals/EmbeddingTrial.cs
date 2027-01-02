using Kerbscope.Agents.Llm;
using Kerbscope.Core.Rag;

namespace Kerbscope.Evals;

/// <param name="ShortParts">Also compare with each short part that people read, and keep the best.</param>
/// <param name="WithWords">Join the order with today's search by reciprocal rank fusion.</param>
/// <param name="CutOff">A passage that is less alike than this is not shown by the embeddings.</param>
public sealed record EmbeddingVariant(bool ShortParts, bool WithWords, double CutOff);

/// <summary>The searches that the trial of #668 compares.</summary>
public sealed class EmbeddingTrial(IReadOnlyList<RagDocumentChunk> passages, IRagKnowledgeStore today)
{
    /// <summary>Today's search takes the rest of its order from the same number of passages.</summary>
    public const int Joined = 5;

    private readonly Dictionary<string, IReadOnlyList<string>> _byWords = new(StringComparer.Ordinal);

    /// <summary>Everything that the trial may score, and one that is not in the list cannot win.</summary>
    public static IReadOnlyList<EmbeddingVariant> Variants { get; } =
    [
        .. from shortParts in new[] { false, true }
           from withWords in new[] { false, true }
           from step in Enumerable.Range(0, 31)
           select new EmbeddingVariant(shortParts, withWords, 0.10 + (step * 0.02))
    ];

    /// <summary>
    /// The one variant for the held-back set, with <see cref="EmbeddingClient.Large"/>. Fixed on 1 January 2027, before its
    /// held-back score existed. A change needs a new held-back set first.
    /// </summary>
    public static EmbeddingVariant Winner { get; } = Variants.Single(v => v is { ShortParts: false, WithWords: false, CutOff: > 0.31 and < 0.33 });

    /// <summary>The texts that stand for a passage: what today's search reads, and each short part.</summary>
    public static IReadOnlyList<string> Texts(RagDocumentChunk passage) =>
        [EmbeddingText.Of(passage), .. passage.ShortParts.Select(part => $"{part.Title}\n{string.Join(", ", part.UseFor)}\n{part.Words}")];

    /// <summary>
    /// The best variant on the questions that may shape the search. The rule was written before the first result: of those
    /// that show no more only-wrong answers than today, the most right in the first two, then the most right first, then the
    /// fewest wrong. Between equals, the simplest, and then the cut-off in the middle of its equals.
    /// </summary>
    public async Task<(EmbeddingVariant Variant, RagScore Score)?> ChooseAsync(
        EmbeddingVectors vectors, IReadOnlyList<RagQuestion> questions, Func<EmbeddingVariant, bool>? among = null)
    {
        var most = (await RagQuestions.ScoreAsync(questions, question => TodayAsync(question))).WrongShown;
        var scored = new List<(EmbeddingVariant Variant, RagScore Score)>();
        foreach (var variant in Variants.Where(among ?? (_ => true)))
        {
            scored.Add((variant, await RagQuestions.ScoreAsync(questions, question => SearchAsync(vectors, variant, question))));
        }

        var best = scored
            .Where(item => item.Score.WrongShown <= most)
            .GroupBy(item => (item.Score, item.Variant.ShortParts, item.Variant.WithWords))
            .OrderByDescending(group => group.Key.Score.FirstTwo)
            .ThenByDescending(group => group.Key.Score.First)
            .ThenBy(group => group.Key.Score.WrongShown)
            .ThenBy(group => (group.Key.ShortParts ? 1 : 0) + (group.Key.WithWords ? 1 : 0))
            .FirstOrDefault()?
            .OrderBy(item => item.Variant.CutOff)
            .ToList();
        return best?[best.Count / 2];
    }

    /// <summary>What the app would send: the question with anything like a number plate hidden, such as "im 19".</summary>
    public static string Typed(RagQuestion question) => PromptPrivacy.RedactRegistration(question.Question, null);

    public async Task<IReadOnlyList<string>> TodayAsync(RagQuestion question, int top = RagQuestions.Shown) =>
        [.. (await today.SearchAsync(new RagSearchRequest(question.Question, TopK: top))).Select(hit => hit.Chunk.SectionRef)];

    public async Task<IReadOnlyList<string>> SearchAsync(EmbeddingVectors vectors, EmbeddingVariant variant, RagQuestion question)
    {
        var byMeaning = passages
            .Select(passage => (passage.SectionRef, Likeness: Texts(passage)
                .Take(variant.ShortParts ? int.MaxValue : 1)
                .Max(text => vectors.Likeness(Typed(question), text))))
            .Where(hit => hit.Likeness >= variant.CutOff)
            .OrderByDescending(hit => hit.Likeness)
            .ThenBy(hit => hit.SectionRef, StringComparer.Ordinal)
            .Select(hit => hit.SectionRef)
            .ToList();
        if (!variant.WithWords)
        {
            return byMeaning;
        }

        // The same for every variant.
        if (!_byWords.TryGetValue(question.Question, out var byWords))
        {
            byWords = _byWords[question.Question] = await TodayAsync(question, Joined);
        }

        return Join(byMeaning, byWords);
    }

    /// <summary>Reciprocal rank fusion of two orders.</summary>
    public static IReadOnlyList<string> Join(IReadOnlyList<string> byMeaning, IReadOnlyList<string> byWords) =>
    [
        .. byMeaning.Union(byWords)
            .OrderByDescending(passage => Share(byMeaning, passage) + Share(byWords, passage))
            .ThenBy(passage => passage, StringComparer.Ordinal)
    ];

    private static double Share(IReadOnlyList<string> order, string passage)
    {
        var place = order.ToList().IndexOf(passage);
        return place < 0 ? 0 : 1.0 / (HybridRrfRanker.DefaultRrfK + place + 1);
    }
}

/// <summary>The questions of the trial, and where its vectors are kept.</summary>
public static class EmbeddingTrialData
{
    public static readonly IReadOnlyList<string> Models = [EmbeddingClient.Small, EmbeddingClient.Large];

    /// <summary>The tuning set and search.json. Follow-ups and recalls wait for later steps.</summary>
    public static IReadOnlyList<RagQuestion> ToChooseWith() =>
    [
        .. RagQuestions.Load(RagQuestions.Tuning).Where(question => question.Kind is "rule" or "none" or "unclear"),
        .. EvalSet.Load("search.json").Select(question => new RagQuestion(question.Id, "rule", null, question.Question, [question.Expected]))
    ];

    /// <summary>Every text that a score needs, once.</summary>
    public static IReadOnlyList<string> Texts() =>
    [
        .. RagQuestions.Passages().SelectMany(EmbeddingTrial.Texts)
            .Concat(ToChooseWith().Select(EmbeddingTrial.Typed))
            .Concat(RagQuestions.Load(RagQuestions.Tuning).Select(EmbeddingTrial.Typed))
            .Concat(RagQuestions.Load(RagQuestions.HeldBack).Select(EmbeddingTrial.Typed))
            .Distinct(StringComparer.Ordinal)
    ];

    public static string FileOf(string model) => $"rag/vectors/{model}.bin";
}
