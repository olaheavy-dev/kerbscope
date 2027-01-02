using System.Text;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Finding;

/// <summary>
/// The search finds a few guides, and one call chooses among them (#674). With <c>GuideSearch__IsOn</c> the search is by
/// meaning. It stays small when the guides grow, and the AI cannot choose a guide that the search missed.
/// </summary>
internal sealed class FoundGuideReader(IChatClient ai, UkVehicleDataMcpTools data, LlmOptions llm, ILogger<FoundGuideReader>? logger = null)
    : FactFinder(data, llm, logger)
{
    /// <summary>For all the searches of one question together.</summary>
    internal const int MostGuides = 6;

    /// <summary>More than we read, because a guide that may not show is left out after the search.</summary>
    private const int MostHits = 20;

    public const string Instructions = SharedInstructions +
        "\nThe user message has the guides that our search found, then the earlier questions, the checked facts and the question. " +
        "Each guide and each fact starts with its id. A guide that was found can be about something else.";

    /// <summary>
    /// "Is that dangerous?" alone finds nothing, and nobody knows yet which earlier question it goes on from. So we search for
    /// the question alone and for it after each earlier one, and take the best of each in turn.
    /// </summary>
    internal static async Task<(IReadOnlyList<KnowledgeHitDto> Guides, bool OneFailed)> SearchAsync(
        UkVehicleDataMcpTools data, FindingQuestion question, CancellationToken ct)
    {
        var asked = PromptPrivacy.RedactRegistration(question.Request.Message, question.Request.RegistrationNumber);
        string[] texts = [asked, .. EarlierQuestions.Usable(question.Request).Reverse().Select(earlier => $"{earlier.Question} {asked}")];
        var results = await Task.WhenAll(texts.Select(text => data.SearchForAPersonAsync(text, text, MostHits, ct, everyPart: true)));
        var guides = results
            .SelectMany((result, search) => Allowed(result.Hits, question).Select((guide, place) => (guide, place, search)))
            .OrderBy(hit => hit.place)
            .ThenBy(hit => hit.search)
            .Select(hit => hit.guide)
            .DistinctBy(guide => guide.SectionRef)
            .Take(MostGuides);
        return ([.. guides], results.Any(result => result.Error is not null));
    }

    private protected override async Task<string> BeforeTheQuestionAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, CancellationToken ct)
    {
        var (guides, oneFailed) = await SearchAsync(Data, question, ct);
        found.LookedForGuides = true;
        found.ASearchFailed |= oneFailed;
        var text = new StringBuilder("Guides:\n").AppendLine(guides.Count == 0 ? "none" : string.Join('\n', guides.Select(guide => Line(guide, found))));
        await AppendCodesAsync(text, found, earlierCodes, ct);
        return text.ToString();
    }

    private protected override Task<(string Json, string? ModelId)> AskAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, string prompt, CancellationToken person, CancellationToken ct) =>
        AskOnceAsync(ai, "found-guide-reader", Options(AiStep.ReadFoundGuides, Instructions, person), prompt, ct);
}
