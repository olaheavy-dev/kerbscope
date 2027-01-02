using Kerbscope.Agents.Harness;
using Kerbscope.Core.Models;
using Kerbscope.MCP;
using static System.FormattableString;

namespace Kerbscope.Agents.Finding;

/// <summary>A lookup that the answer rests on, for its receipt.</summary>
internal sealed record FindingLookup(string Tool, bool Succeeded, string Summary);

/// <summary>What the AI chose, in our own facts and words.</summary>
internal sealed record FoundAnswer(
    IReadOnlyList<AnswerFact> Shown, EarlierFact? Earlier, IReadOnlyList<KnowledgeHitDto> Guides, IReadOnlyList<FindingLookup> Lookups,
    FindingOutcome Outcome, string? ModelId);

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
    public FoundAnswer Take(ChosenFacts chosen, string? modelId)
    {
        KnowledgeHitDto[] guides = [.. chosen.Ids.Select(GuideOf).OfType<KnowledgeHitDto>().Take(MostGuides)];
        var shown = FactSelection.InOrder(ours.Where(fact => fact.AlwaysShow || chosen.Ids.Contains(fact.Id)).Concat(AnswerFacts.FromPassages(guides)));
        var codeId = chosen.Ids.FirstOrDefault(_codes.ContainsKey);
        List<FindingLookup> lookups = [];
        EarlierFact? earlier = null;
        if (codeId is not null)
        {
            var (number, entry) = _codes[codeId];
            earlier = EarlierFact.OfCode(
                number, entry, [], comesFirst: chosen.Ids[0] == codeId, saysNoAnswer: chosen.Outcome != FindingOutcome.Answered);
            lookups.Add(new("lookup_obd_code", true, $"OBD {entry.Code} ({entry.StandardSource}): {entry.Description}."));
        }

        lookups.Add(new("search_uk_knowledge", guides.Length > 0, guides.Length == 0
            ? "No matching source found for this question."
            : $"Sources found: {guides.Length}. {string.Join(", ", guides.Select(g => $"{g.SectionRef} ({g.Citation.Licence})"))}."));

        // Without a choice, a car's records are still the answer that the person gets today.
        return new(shown.Count == 0 && earlier is null ? FactSelection.InOrder(ours) : shown, earlier, guides, lookups, chosen.Outcome, modelId);
    }

    private KnowledgeHitDto? GuideOf(string id) => _guides.Where((_, at) => id == Invariant($"guide.{at + 1}")).FirstOrDefault();

    private static string IdOf(ObdCodeEntry entry) => $"code.{entry.Code}";
}
