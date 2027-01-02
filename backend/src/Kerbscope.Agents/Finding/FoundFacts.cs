using Kerbscope.Agents.Harness;
using Kerbscope.MCP;
using static System.FormattableString;

namespace Kerbscope.Agents.Finding;

/// <summary>A lookup that the answer rests on, for its receipt.</summary>
internal sealed record FindingLookup(string Tool, bool Succeeded, string Summary);

/// <summary>What the AI chose, in our own facts and words.</summary>
/// <param name="About">The earlier question that the new one is about, from 1 in what was sent, or 0. For the trial's report.</param>
/// <param name="CutGuides">Guides that the AI chose and that had no room.</param>
internal sealed record FoundAnswer(
    IReadOnlyList<AnswerFact> Shown, EarlierFact? Earlier, IReadOnlyList<KnowledgeHitDto> Guides, IReadOnlyList<FindingLookup> Lookups,
    FindingOutcome Outcome, string? ModelId, int About, int CutGuides);

/// <summary>
/// Everything that the AI may choose from for one question, each with one id. Nothing here reaches the answer until the
/// whole reply is accepted, so a reply that we refuse leaves nothing behind.
/// </summary>
internal sealed class FoundFacts(IReadOnlyList<AnswerFact> ours)
{
    /// <summary>As many as an answer can show today.</summary>
    public const int MostGuides = 2;

    private readonly List<KnowledgeHitDto> _guides = [];
    private readonly Dictionary<string, (int Number, ObdCodeEntry Entry)> _codes = new(StringComparer.Ordinal);

    public IReadOnlyList<AnswerFact> Ours => ours;

    public bool ASearchFailed { get; set; }

    /// <summary>The guides were searched or read, so the answer may say so.</summary>
    public bool LookedForGuides { get; set; }

    /// <summary>A second search can find the same passage, and then it keeps its id.</summary>
    public string Add(KnowledgeHitDto guide)
    {
        var at = _guides.FindIndex(known => known.SectionRef == guide.SectionRef);
        if (at < 0)
        {
            at = _guides.Count;
            _guides.Add(guide);
        }

        return Invariant($"guide.{at + 1}");
    }

    /// <param name="number">The earlier question that has the code, from 1 in the list that the page sent.</param>
    public string Add(ObdCodeEntry entry, int number)
    {
        _codes[IdOf(entry)] = (number, entry);
        return IdOf(entry);
    }

    public bool Has(string id) => ours.Any(fact => fact.Id == id) || _codes.ContainsKey(id) || GuideOf(id) is not null;

    /// <summary>The warnings always show. Then what the AI chose, in the order of every answer (decision 0006).</summary>
    /// <param name="codesIn">Every code that the earlier question with this number has, also those that the AI left out.</param>
    public FoundAnswer Take(ChosenFacts chosen, string? modelId, Func<int, IEnumerable<string>> codesIn)
    {
        KnowledgeHitDto[] all = [.. chosen.Ids.Select(GuideOf).OfType<KnowledgeHitDto>()];
        KnowledgeHitDto[] guides = [.. all.Take(MostGuides)];
        var shown = FactSelection.InOrder(ours.Where(fact => fact.AlwaysShow || chosen.Ids.Contains(fact.Id)).Concat(AnswerFacts.FromPassages(guides)));
        string[] codes = [.. chosen.Ids.Where(_codes.ContainsKey)];
        List<FindingLookup> lookups = [];
        EarlierFact? earlier = null;
        if (codes.Length > 0)
        {
            // An answer has room for one code. It names the others of that question, as today, and any other that the AI chose.
            var (number, entry) = _codes[codes[0]];
            string[] notChecked = [.. codesIn(number).Concat(codes[1..].Select(id => _codes[id].Entry.Code)).Where(code => code != entry.Code).Distinct()];
            // Without an open car, the page shows nothing after an earlier fact that comes first. So a guide, or a code of the new
            // question, makes it stand below them.
            var standsAlone = guides.Length == 0 && shown.All(fact => fact.Id != AnswerFacts.ObdCode);
            earlier = EarlierFact.OfCode(
                number, entry, notChecked, comesFirst: standsAlone && chosen.Ids[0] == codes[0], saysNoAnswer: chosen.Outcome != FindingOutcome.Answered);
            lookups.Add(new("lookup_obd_code", true, $"OBD {entry.Code} ({entry.StandardSource}): {entry.Description}."));
        }

        if (LookedForGuides)
        {
            lookups.Add(new("search_uk_knowledge", guides.Length > 0, guides.Length == 0
                ? "No matching source found for this question."
                : $"Sources found: {guides.Length}. {string.Join(", ", guides.Select(g => $"{g.SectionRef} ({g.Citation.Licence})"))}."));
        }

        // Without a choice, a car's records are still the answer that the person gets today.
        return new(shown.Count == 0 && earlier is null ? FactSelection.InOrder(ours) : shown, earlier, guides, lookups, chosen.Outcome, modelId, chosen.About, all.Length - guides.Length);
    }

    private KnowledgeHitDto? GuideOf(string id) => _guides.Where((_, at) => id == Invariant($"guide.{at + 1}")).FirstOrDefault();

    private static string IdOf(ObdCodeEntry entry) => $"code.{entry.Code}";
}
