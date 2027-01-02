using System.Text.RegularExpressions;

namespace Kerbscope.Core.Rag;

/// <summary>
/// Today's search, in memory and with no key: a word score and the likeness of groups of three characters, joined by
/// Reciprocal Rank Fusion (RRF, k = 60). The search by meaning falls back on it, and shares its rules for the situation and
/// for a section that the question names (decision 0013).
/// </summary>
public static partial class HybridRrfRanker
{
    public const int DefaultRrfK = 60;
    public const double MinimumLexicalScore = 2.0;
    public const double MinimumSemanticOnlyScore = 0.45;

    /// <summary>The section with the right to a full refund that ends first when a car is faulty.</summary>
    private const string ThirtyDays = "CRA 2015 s.22";

    [GeneratedRegex(@"[a-z0-9]+(?:\.[0-9]+)*", RegexOptions.CultureInvariant)]
    private static partial Regex TokenRegex();

    // The numbers after "section", "s." or "reg", such as both in "sections 22 and 24". "Model S 75" is a car.
    private const string NumberList = @"(?:(?:no\.?|numbers?)\s*)?(?:(\d+(?:\.\d+)*)(?![a-z0-9])(?:\s*(?:,|&|/|-|–|and|or|to)\s*)*)+";

    [GeneratedRegex(@"(?:§|(?<![\w'’]|\b(?:model|galaxy|class)\s+)(?:sections?|sect?|ss?)(?![a-z0-9]))[\s.:(-]*" + NumberList, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex SectionNumbersRegex();

    [GeneratedRegex(@"\b(?:regulations?|regs?)(?![a-z0-9])[\s.:(-]*" + NumberList, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex RegulationNumbersRegex();

    [GeneratedRegex(@"\bcat(?:egory)?\.?[\s-]s\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CategorySRegex();

    // People often write "s75 claim". Other numbers need a gap, because "S24" is a phone.
    [GeneratedRegex(@"\bs75\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Section75ShortRegex();

    [GeneratedRegex(@"\b(?:cra|cca|ccr|consumer (?:rights|credit) act|consumer contracts)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ActNameRegex();

    // A law that we have nothing from. "Act 1979" alone is enough, and "how does a dealer act" is no law.
    [GeneratedRegex(@"(?<!\b(?:consumer rights|consumer credit)\s+)\bact\s+(?:of\s+)?(?:19|20)\d\d\b|\b(?:sale of goods|goods and services|road traffic|misrepresentation|consumer protection|contract terms|limitation)\s+act\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex OtherActRegex();

    // The numbers straight after an Act, such as "CRA 23", "CCA 1974 s99" or "CRA 22 and 24". "CRA 2015" is a year, and
    // "under the CRA 24 days" a time. So the question must end there, or go on with a word that a number cannot count.
    [GeneratedRegex(@"\b(?:cra|cca|ccr|consumer (?:rights|credit) act|consumer contracts(?: regulations)?)\s+(?:(?:19|20)\d\d\s+)?(?:(?:s\.?\s*)?(\d{1,3})(?!\w|\.\d)(?:\s*(?:,|&|and|or)\s*(?=(?:s\.?\s*)?\d))?)+(?=\s*(?:$|[?!.,;)](?!\d)|(?:says?|said|means?|appl(?:y|ies)|covers?|helps?|protects?|works?|gives?|claims?|rights?|if|when|for|about|please|is|are|does|do)\b))", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex NumberAfterActRegex();

    // "s23", read as a section only in a question that names an Act. "Galaxy S24" stays a phone.
    [GeneratedRegex(@"(?<!\b(?:model|galaxy|class)\s+)\bs(\d{1,3})(?![\w.])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ShortSectionRegex();

    [GeneratedRegex(@"\b(?:mot|advisor(?:y|ies)|fail(?:s|ed|ure)?|certificate|defects?|brakes?|discs?|drums?|wheels?|tyres?|tread|chassis|sills?|subframe|corrosion|corroded|rust(?:y|ed)?|dpf|exhaust|emissions?|smoke)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CarPartRegex();

    // "Not on finance" and "I did not buy it online" say that a rule for that situation does not fit. Only words about buying
    // can stand between, so "not happy, can I cancel?" still asks about cancelling.
    [GeneratedRegex(@"(?:\b(?:not|never)|n['’]?t)\s+(?:(?:buy|buying|bought|order|ordered|pay|paying|paid|it|the|this|a|my|car|been|on|by|over|with|through|using|under)\s+)+(?:online|on-line|internet|website|app|(?:tele)?phone|finance|hp|pcp|pch|hire[\s-]+purchase|loan)\b", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex DenialRegex();

    private static readonly HashSet<string> StopWords = new(StringComparer.Ordinal)
    {
        "a", "about", "an", "and", "any", "are", "as", "at", "be", "best", "by",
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

        // A number counts only when the question uses it as a reference: after "section", "s." or "reg",
        // in a question that names an Act, or as a dotted MOT item (5.2.3) next to a car word. Any other
        // number matches nothing, though it still counts as a word of the question.
        // A lone "s" is the write-off category in "Cat S". Anywhere else it is left over from "dealer's" or "s 75".
        var namesCategoryS = CategorySRegex().IsMatch(query);
        var queryTokens = Tokenize(OneSpelling.OfQuestion(query)).Where(t => t != "s" || namesCategoryS).Distinct(StringComparer.Ordinal).ToList();
        var named = NamedReferences(query);
        // These help to find a passage, but they are not words of the question, so they do not count as such below.
        var also = OneSpelling.AlsoAsks(query);
        var matchableTokens = MatchableTokens(query, queryTokens, named.Numbers).Concat(Tokenize(also)).Distinct(StringComparer.Ordinal).ToList();
        var queryTrigrams = BuildTrigramVector(OneSpelling.OfQuestion(query));

        var lexicalScored = corpus
            .Select((chunk, idx) =>
            {
                var match = ScoreLexical(query, matchableTokens, chunk, named.CanBe(chunk));
                return (Index: idx, match.Score, match.MatchedTokens, match.MatchedSectionRef, match.MatchedSpecificToken);
            })
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Index)
            .ToList();

        var semanticScored = corpus
            .Select((chunk, idx) => (Index: idx, Score: CosineSimilarity(queryTrigrams, BuildTrigramVector(OneSpelling.Of($"{chunk.SectionRef} {chunk.Title} {chunk.SearchText}")))))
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

        var hits = corpus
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
            // A section that the question names comes first, whatever the other words match.
            .OrderByDescending(h => NamesSection(h.Chunk, named))
            .ThenByDescending(h => h.Score)
            .ThenBy(h => h.LexicalRank)
            .ToList();

        return ForTheSituation(query, hits).Take(topK).ToList();
    }

    /// <summary>
    /// Some passages are a right for one situation only, such as a car bought online, and must not answer a question about a
    /// fault (#626). Takes out those of another situation, and puts the rest in the order for this one. Every search uses it.
    /// </summary>
    /// <param name="bestFirst">What a search found for <paramref name="query"/>.</param>
    public static IReadOnlyList<RagSearchHit> ForTheSituation(string query, IReadOnlyList<RagSearchHit> bestFirst)
    {
        var named = NamedReferences(query);
        var notDenied = DenialRegex().Replace(query, " ");
        var asked = $"{notDenied} {OneSpelling.AlsoAsks(notDenied)}";
        bool IsAbout(RagDocumentChunk chunk) =>
            chunk.OnlyFor.Count == 0 || ShortPart.HasOneOf(asked, chunk.OnlyFor) || IsNamed(query, chunk, named);
        var hits = bestFirst.Where(h => IsAbout(h.Chunk)).ToList();
        var seconds = bestFirst.Where(h => !IsAbout(h.Chunk) && ShortPart.HasOneOf(asked, h.Chunk.SecondFor)).ToList();

        // "Delivery" and "no fault" do not say how the person bought the car, so such a rule comes after another rule of law.
        // With home delivery, or a wish to return the car, it also comes when no other rule of law fits.
        var isHomeDelivery = ShortPart.HasOneOf(asked, ["distance delivery"]);
        var isAtADistance = isHomeDelivery || ShortPart.HasOneOf(asked, ["at a distance"]);
        if (isHomeDelivery || ShortPart.HasOneOf(asked, ["return"]) || (hits.Count > 0 && hits[0].Chunk.Collection == RagCollection.Statutes))
        {
            hits.InsertRange(Math.Min(1, hits.Count), seconds);
        }

        // The chat shows two. The 14 days of a car bought at a distance end before every other right, so they are one of them.
        // For a fault, the 30-day right comes before them, or the best other rule when the question counts months.
        if (named.Numbers.Count == 0 && isAtADistance && hits.Find(h => h.Chunk.SecondFor.Count > 0) is { } note)
        {
            var namesAFault = OneSpelling.NamesAFault(notDenied);
            var rule = (namesAFault && !OneSpelling.CountsMonths(notDenied) ? hits.Find(h => h.Chunk.SectionRef == ThirtyDays) : null)
                ?? hits.Find(h => h != note && h.Chunk.Collection == RagCollection.Statutes);
            if (rule is not null && (namesAFault || seconds.Contains(note)))
            {
                hits.Remove(rule);
                hits.Remove(note);
                hits.InsertRange(0, [rule, note]);
            }
            else if (hits.IndexOf(note) > 1)
            {
                hits.Remove(note);
                hits.Insert(1, note);
            }
        }

        return hits;
    }

    /// <summary>
    /// The question names this section, such as "Section 99". It comes first in every search, because sections next to each
    /// other mean nearly the same.
    /// </summary>
    public static bool NamesSection(string query, RagDocumentChunk chunk) => NamesSection(chunk, NamedReferences(query));

    private static bool NamesSection(RagDocumentChunk chunk, NamedSections named) =>
        named.CanBe(chunk) && Tokenize(chunk.SectionRef).Any(named.Numbers.Contains);

    /// <param name="Numbers">Written as the corpus writes them, such as "s.23" or "reg.29".</param>
    /// <param name="Laws">The laws that the question names, by their short names. "other" is one that we have nothing from.</param>
    private sealed record NamedSections(HashSet<string> Numbers, HashSet<string> Laws)
    {
        /// <summary>
        /// Section 9 of the Consumer Credit Act is not section 9 of the Consumer Rights Act (#597). With no law in the
        /// question, a number can be of any.
        /// </summary>
        public bool CanBe(RagDocumentChunk chunk) =>
            Laws.Count == 0 || LawOf(chunk) is not { } law || Laws.Contains(law);
    }

    private static string? LawOf(RagDocumentChunk chunk) =>
        chunk.SectionRef.Split(' ')[0] is var law && LawNames.ContainsKey(law) ? law : null;

    /// <summary>The laws in our sources as people write them, by the short name that starts a section, such as "CCR 2013 reg.29".</summary>
    private static readonly Dictionary<string, string[]> LawNames = new(StringComparer.Ordinal)
    {
        ["CCR"] = ["ccr", "consumer contracts regulations", "consumer contract regulations", "consumer contracts regs", "consumer contract regs"],
        ["CCA"] = ["cca", "consumer credit act"],
        ["CRA"] = ["cra", "consumer rights act"]
    };

    // The name of the law alone is enough, such as "What is the CCR 2013?" or "What are the Consumer Contracts Regulations?".
    private static bool IsNamed(string query, RagDocumentChunk chunk, NamedSections named) =>
        NamesSection(chunk, named) || (LawOf(chunk) is { } law && ShortPart.HasOneOf(query, LawNames[law]));

    private static (double Score, int MatchedTokens, bool MatchedSectionRef, bool MatchedSpecificToken) ScoreLexical(
        string rawQuery,
        List<string> queryTokens,
        RagDocumentChunk chunk,
        bool canBeNamed)
    {
        if (queryTokens.Count == 0)
        {
            return (0, 0, false, false);
        }

        var sectionTokens = Tokenize(chunk.SectionRef).ToHashSet(StringComparer.Ordinal);
        var titleTokens = Tokenize(OneSpelling.Of(chunk.Title)).ToHashSet(StringComparer.Ordinal);
        var contentTokens = Tokenize(OneSpelling.Of(chunk.SearchText)).ToHashSet(StringComparer.Ordinal);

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

            if (sectionTokens.Contains(token) && (canBeNamed || !token.Any(char.IsDigit)))
            {
                score += token.Any(char.IsDigit) ? 4.0 : 1.0;
                tokenMatched = true;
                if (token.Any(char.IsDigit))
                {
                    matchedSectionRef = true;
                }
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

    /// <summary>The words of the question, plus its section references written as the corpus writes them, such as "s.75".</summary>
    private static List<string> MatchableTokens(string query, IReadOnlyList<string> queryTokens, IEnumerable<string> named)
    {
        var namesAct = ActNameRegex().IsMatch(query);
        var namesCarPart = CarPartRegex().IsMatch(query);
        var numbers = queryTokens.Where(t => char.IsAsciiDigit(t[0])).ToList();
        var tokens = queryTokens
            .Where(t => !char.IsAsciiDigit(t[0]) || (t.Count(c => c == '.') >= 2 ? namesCarPart : namesAct))
            .Concat(named);
        if (namesAct)
        {
            tokens = tokens.Concat(numbers.SelectMany(n => new[] { "s." + n, "reg." + n }));
        }

        if (Section75ShortRegex().IsMatch(query))
        {
            tokens = tokens.Append("s.75");
        }

        return tokens.Distinct(StringComparer.Ordinal).ToList();
    }

    private static NamedSections NamedReferences(string query)
    {
        var named = ReferenceNumbers(SectionNumbersRegex(), query).Select(n => n.Contains('.') ? n : "s." + n)
            .Concat(ReferenceNumbers(RegulationNumbersRegex(), query).Select(n => "reg." + n))
            .Concat(ReferenceNumbers(NumberAfterActRegex(), query).SelectMany(n => new[] { "s." + n, "reg." + n }));
        if (ActNameRegex().IsMatch(query))
        {
            named = named.Concat(ReferenceNumbers(ShortSectionRegex(), query).Select(n => "s." + n));
        }

        var laws = ActNameRegex().Matches(query).Select(m => m.Value.ToUpperInvariant() switch
        {
            "CRA" or "CONSUMER RIGHTS ACT" => "CRA",
            "CCA" or "CONSUMER CREDIT ACT" => "CCA",
            _ => "CCR"
        });
        return new(
            named.ToHashSet(StringComparer.Ordinal),
            (OtherActRegex().IsMatch(query) ? laws.Append("other") : laws).ToHashSet(StringComparer.Ordinal));
    }

    private static IEnumerable<string> ReferenceNumbers(Regex regex, string query) =>
        regex.Matches(query).SelectMany(m => m.Groups[1].Captures.Select(c => c.Value));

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
