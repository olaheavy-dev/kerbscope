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
    public const double MinimumLexicalScore = 2.0;
    public const double MinimumSemanticOnlyScore = 0.45;

    [GeneratedRegex(@"[a-z0-9]+(?:\.[0-9]+)*", RegexOptions.CultureInvariant)]
    private static partial Regex TokenRegex();

    private static readonly HashSet<string> StopWords = new(StringComparer.Ordinal)
    {
        "a", "about", "an", "and", "are", "as", "at", "be", "best", "by",
        "can", "could", "did", "do", "does", "for", "from", "get", "good",
        "got", "has", "have", "how", "i", "if", "in", "into", "is", "it",
        "just", "know", "many", "may", "me", "might", "much", "must", "my",
        "need", "of", "on", "or", "our", "please", "really", "should", "tell",
        "that", "the", "their", "them", "there", "these", "they", "this",
        "those", "to", "us", "very", "was", "we", "what", "when", "where",
        "which", "who", "why", "will", "with", "would", "you", "your"
    };

    private static readonly HashSet<string> GenericRegionTokens = new(StringComparer.Ordinal)
    {
        "uk", "london", "england", "scotland", "wales", "britain", "british"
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

        var queryTokens = Tokenize(query).Distinct(StringComparer.Ordinal).ToList();
        var queryTrigrams = BuildTrigramVector(query);

        var lexicalScored = corpus
            .Select((chunk, idx) =>
            {
                var match = ScoreLexical(query, queryTokens, chunk);
                return (Index: idx, match.Score, match.MatchedTokens, match.MatchedSectionRef, match.MatchedSpecificToken);
            })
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

        var lexicalMatchByIndex = lexicalScored.ToDictionary(x => x.Index, x => x);
        var semanticScoreByIndex = semanticScored.ToDictionary(x => x.Index, x => x.Score);

        return corpus
            .Select((chunk, idx) =>
            {
                var lexRank = lexicalRanks[idx];
                var semRank = semanticRanks[idx];
                var lex = lexicalMatchByIndex[idx];
                var semScore = semanticScoreByIndex[idx];
                var tokenCoverage = queryTokens.Count > 0 ? (double)lex.MatchedTokens / queryTokens.Count : 0.0;
                var hasLexicalSignal =
                    lex.MatchedSectionRef ||
                    (lex.MatchedTokens >= 2 && lex.Score >= MinimumLexicalScore) ||
                    (lex.MatchedTokens == 1 &&
                     lex.MatchedSpecificToken &&
                     ((tokenCoverage >= 0.5 && lex.Score >= MinimumLexicalScore) || tokenCoverage >= 1.0));
                var hasSignal = hasLexicalSignal || semScore >= MinimumSemanticOnlyScore;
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

    private static (double Score, int MatchedTokens, bool MatchedSectionRef, bool MatchedSpecificToken) ScoreLexical(
        string rawQuery,
        IReadOnlyList<string> queryTokens,
        RagDocumentChunk chunk)
    {
        if (queryTokens.Count == 0)
        {
            return (0, 0, false, false);
        }

        var sectionTokens = Tokenize(chunk.SectionRef).ToHashSet(StringComparer.Ordinal);
        var titleTokens = Tokenize(chunk.Title).ToHashSet(StringComparer.Ordinal);
        var contentTokens = Tokenize(chunk.Content).ToHashSet(StringComparer.Ordinal);

        double score = 0;
        var matchedTokens = 0;
        var matchedSectionRef = false;
        var matchedSpecificToken = false;

        if (rawQuery.Contains(chunk.SectionRef, StringComparison.OrdinalIgnoreCase))
        {
            score += 6.0;
            matchedSectionRef = true;
            matchedSpecificToken = true;
        }

        foreach (var token in queryTokens)
        {
            var tokenMatched = false;

            if (sectionTokens.Contains(token))
            {
                score += token.Any(char.IsDigit) ? 4.0 : 1.0;
                tokenMatched = true;
                if (token.Any(char.IsDigit))
                {
                    matchedSectionRef = true;
                }
            }
            else if (sectionTokens.Any(st => st.EndsWith("." + token, StringComparison.Ordinal) || st == "s." + token))
            {
                score += 3.5;
                tokenMatched = true;
                matchedSectionRef = true;
            }

            if (titleTokens.Contains(token))
            {
                score += 2.0;
                tokenMatched = true;
            }

            if (contentTokens.Contains(token))
            {
                score += 1.0;
                tokenMatched = true;
            }

            if (tokenMatched)
            {
                matchedTokens++;
                if (!GenericRegionTokens.Contains(token))
                {
                    matchedSpecificToken = true;
                }
            }
        }

        return (score, matchedTokens, matchedSectionRef, matchedSpecificToken);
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
