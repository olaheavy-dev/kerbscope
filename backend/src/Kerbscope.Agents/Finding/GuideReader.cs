using System.Text;
using Kerbscope.Agents.Llm;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging;

namespace Kerbscope.Agents.Finding;

/// <summary>
/// One call that reads every guide (#674). It cannot miss one through bad search words. It works while all the guides are
/// short: about 37 KB on 2 January 2027.
/// </summary>
internal sealed class GuideReader(IChatClient ai, UkVehicleDataMcpTools data, LlmOptions llm, ILogger<GuideReader>? logger = null)
    : FactFinder(data, llm, logger)
{
    public const string Instructions = SharedInstructions +
        "\nThe user message has every guide that we have, then the earlier questions, the checked facts and the question. Each guide " +
        "and each fact starts with its id.";

    private protected override async Task<string> BeforeTheQuestionAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, CancellationToken person, CancellationToken ct)
    {
        var text = new StringBuilder("Guides:\n").AppendJoin('\n', Allowed(Data.AllGuides(), question).Select(guide => Line(guide, found))).AppendLine();
        found.LookedForGuides = true;
        await AppendCodesAsync(text, found, earlierCodes, ct);
        return text.ToString();
    }

    private protected override Task<(string Json, string? ModelId)> AskAsync(
        FindingQuestion question, FoundFacts found, IReadOnlyDictionary<string, int> earlierCodes, string prompt, CancellationToken person, CancellationToken ct) =>
        AskOnceAsync(ai, "guide-reader", Options(AiStep.ReadGuides, Instructions, person), prompt, ct);
}
