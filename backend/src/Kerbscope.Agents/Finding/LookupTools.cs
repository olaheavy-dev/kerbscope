using System.ComponentModel;
using Kerbscope.Agents.Llm;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.Agents.Finding;

/// <param name="Result">"found" or "no_match".</param>
internal sealed record LookupResult(string Result, IReadOnlyList<LookupFact> Facts)
{
    /// <param name="lines">Each one starts with its id and a colon.</param>
    public static LookupResult Of(IEnumerable<string> lines)
    {
        LookupFact[] facts = [.. lines.Select(line => line.Split(": ", 2)).Select(parts => new LookupFact(parts[0], parts[1]))];
        return new(facts.Length == 0 ? "no_match" : "found", facts);
    }
}

/// <summary>Apart, because the AI copied the id with its text when it got them as one line, and the reply was lost (#674).</summary>
internal sealed record LookupFact(string Id, string Text);

/// <summary>What the agent may look up for one question. It reads our own data, and can change nothing.</summary>
internal sealed class LookupTools(
    UkVehicleDataMcpTools data, FindingQuestion question, FoundFacts found, Func<string, CancellationToken, Task<string?>> lookUpEarlierCode)
{
    private const int MostPassages = 5;

    /// <summary>A specialist that may look up no codes gets no tool for it.</summary>
    public IList<AITool> All =>
    [
        AIFunctionFactory.Create(SearchAsync, "search_guides"),
        .. question.MayLookUpCodes ? [AIFunctionFactory.Create(LookUpCodeAsync, "lookup_fault_code")] : Array.Empty<AITool>()
    ];

    [Description(
        "Searches our guides to UK law, MOT rules, clean air zones and car problems. Each result is a " +
        "guide with its id. A result can be about something else, so read it before you choose it.")]
    public async Task<LookupResult> SearchAsync(
        [Description("A short question that names the part, the fault or the right, such as: Does a tyre with a lump fail the MOT?")] string words,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(words))
        {
            return LookupResult.Of([]);
        }

        // The AI gets no plate, so this is for one that it writes all the same.
        var safe = PromptPrivacy.RedactRegistration(words, question.Request.RegistrationNumber);
        var result = await data.SearchForAPersonAsync(safe, safe, MostPassages, cancellationToken, everyPart: true);
        found.LookedForGuides = true;
        found.ASearchFailed |= result.Error is not null;
        return LookupResult.Of(FactFinder.Allowed(result.Hits, question).Select(guide => FactFinder.Line(guide, found)));
    }

    [Description("The meaning of a fault code that the person typed in an earlier question.")]
    public async Task<LookupResult> LookUpCodeAsync(
        [Description("The code, such as P0420.")] string code, CancellationToken cancellationToken) =>
        LookupResult.Of(await lookUpEarlierCode(code, cancellationToken) is { } line ? [line] : []);
}
