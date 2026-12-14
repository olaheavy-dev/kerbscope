using System.Text.RegularExpressions;

namespace Kerbside.Core.Rag;

/// <summary>
/// Deterministic hybrid ranker combining lexical token scoring (analogous to
/// PostgreSQL tsvector) with character-trigram cosine similarity via Reciprocal
/// Rank Fusion (RRF, k = 60). Used directly for local and CI execution without
/// external embedding keys, while preserving the exact RRF contract used with pgvector.
/// </summary>
public static partial class HybridRrfRanker
{
    public const int DefaultRrfK = 60;

    [GeneratedRegex(@"[a-z0-9]+(?:\.[0-9]+)*", RegexOptions.CultureInvariant)]
    private static partial Regex TokenRegex();

    private static readonly HashSet<string> StopWords = new(StringComparer.Ordinal)
    {
        "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
        "has", "have", "how", "i", "in", "is", "it", "my", "of", "on",
        "or", "that", "the", "to", "was", "what", "when", "with", "you"
    };

    public static double ComputeRrfScore(int lexicalRank, int semanticRank, int k = DefaultRrfK)
    {
        if (lexicalRank <= 0 || semanticRank <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(lexicalRank), "Ranks must be 1-based positive integers.");
        }

        return (1.0 / (k + lexicalRank)) + (1.0 / (k + semanticRank));
    }

    public static IReadOnlyList<RagSearchHit> Rank(
        string query,
        IReadOnlyList<RagDocumentChunk> corpus,
        int topK = 5,
        int rrfK = DefaultRrfK)
    {
        if (string.IsNullOrWhiteSpace(query) || corpus.Count == 0 || topK <= 0)
        {
            return [];
        }

        var queryTokens = Tokenize(query);
        var queryTrigrams = BuildTrigramVector(query);

        var lexicalScored = corpus
            .Select((chunk, idx) => (Index: idx, Score: ScoreLexical(query, queryTokens, chunk)))
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Index)
            .ToList();

        var semanticScored = corpus
            .Select((chunk, idx) => (Index: idx, Score: CosineSimilarity(queryTrigrams, BuildTrigramVector($"{chunk.SectionRef} {chunk.Title} {chunk.Content}"))))
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Index)
            .ToList();

        var lexicalRanks = new Dictionary<int, int>(corpus.Count);
        for (var i = 0; i < lexicalScored.Count; i++)
        {
            lexicalRanks[lexicalScored[i].Index] = i + 1;
        }

        var semanticRanks = new Dictionary<int, int>(corpus.Count);
        for (var i = 0; i < semanticScored.Count; i++)
        {
            semanticRanks[semanticScored[i].Index] = i + 1;
        }

        var lexicalScoreByIndex = lexicalScored.ToDictionary(x => x.Index, x => x.Score);
        var semanticScoreByIndex = semanticScored.ToDictionary(x => x.Index, x => x.Score);

        return corpus
            .Select((chunk, idx) =>
            {
                var lexRank = lexicalRanks[idx];
                var semRank = semanticRanks[idx];
                var hasSignal = lexicalScoreByIndex[idx] > 0 || semanticScoreByIndex[idx] > 0.05;
                var rrf = hasSignal ? ComputeRrfScore(lexRank, semRank, rrfK) : 0.0;

                return new RagSearchHit(
                    Chunk: chunk,
                    Score: Math.Round(rrf, 6),
                    LexicalRank: lexRank,
                    SemanticRank: semRank,
                    Citation: new RagCitation(
                        chunk.SectionRef,
                        chunk.Title,
                        chunk.CanonicalUrl,
                        chunk.Licence));
            })
            .Where(h => h.Score > 0)
            .OrderByDescending(h => h.Score)
            .ThenBy(h => h.LexicalRank)
            .Take(topK)
            .ToList();
    }

    private static double ScoreLexical(string rawQuery, IReadOnlyList<string> queryTokens, RagDocumentChunk chunk)
    {
        if (queryTokens.Count == 0)
        {
            return 0;
        }

        var sectionTokens = Tokenize(chunk.SectionRef).ToHashSet(StringComparer.Ordinal);
        var titleTokens = Tokenize(chunk.Title).ToHashSet(StringComparer.Ordinal);
        var contentTokens = Tokenize(chunk.Content).ToHashSet(StringComparer.Ordinal);

        double score = 0;

        if (rawQuery.Contains(chunk.SectionRef, StringComparison.OrdinalIgnoreCase))
        {
            score += 6.0;
        }

        foreach (var token in queryTokens)
        {
            if (sectionTokens.Contains(token))
            {
                score += 4.0;
            }
            else if (sectionTokens.Any(st => st.EndsWith("." + token, StringComparison.Ordinal) || st == "s." + token))
            {
                score += 3.5;
            }

            if (titleTokens.Contains(token))
            {
                score += 2.0;
            }

            if (contentTokens.Contains(token))
            {
                score += 1.0;
            }
        }

        return score;
    }

    private static List<string> Tokenize(string text)
    {
        var lower = text.ToLowerInvariant();
        var tokens = new List<string>();
        foreach (Match match in TokenRegex().Matches(lower))
        {
            var token = match.Value;
            if (token.Length > 0 && !StopWords.Contains(token))
            {
                tokens.Add(token);
            }
        }

        return tokens;
    }

    private static Dictionary<string, double> BuildTrigramVector(string text)
    {
        var normalized = $"  {text.ToLowerInvariant().Trim()}  ";
        var counts = new Dictionary<string, double>(StringComparer.Ordinal);
        for (var i = 0; i <= normalized.Length - 3; i++)
        {
            var trigram = normalized.Substring(i, 3);
            counts[trigram] = counts.TryGetValue(trigram, out var existing) ? existing + 1.0 : 1.0;
        }

        return counts;
    }

    private static double CosineSimilarity(Dictionary<string, double> a, Dictionary<string, double> b)
    {
        if (a.Count == 0 || b.Count == 0)
        {
            return 0;
        }

        double dot = 0;
        double normA = 0;
        double normB = 0;

        foreach (var (key, valA) in a)
        {
            normA += valA * valA;
            if (b.TryGetValue(key, out var valB))
            {
                dot += valA * valB;
            }
        }

        foreach (var valB in b.Values)
        {
            normB += valB * valB;
        }

        if (normA == 0 || normB == 0)
        {
            return 0;
        }

        return dot / (Math.Sqrt(normA) * Math.Sqrt(normB));
    }
}
