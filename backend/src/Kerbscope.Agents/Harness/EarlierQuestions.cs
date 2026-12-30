using System.Globalization;
using Kerbscope.Agents.Llm;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// The limits and the cleaning of the earlier questions of a chat (#63). They are untrusted text, and only help the AI
/// to understand a follow-up such as "is that expensive to fix?". They are never evidence, never choose a car and
/// never say who the seller is: every fact comes from a check made for the new question. Nothing here saves or logs
/// them.
/// </summary>
public static class EarlierQuestions
{
    /// <summary>"It" and "that" nearly always point to one of the last few questions. The page sends no more than this.</summary>
    public const int Most = 3;

    /// <summary>The most characters in each, as for a question.</summary>
    public const int MostCharacters = 1_000;

    /// <summary>What the AI gets of each, about two sentences. It is cut after the plates are out, so half a plate never stays.</summary>
    private const int MostSentCharacters = 200;

    /// <summary>The last questions about this car, or about none, without number plates and each on one line.</summary>
    internal static IReadOnlyList<EarlierQuestion> Usable(AgentRunRequest request)
    {
        var car = JevVerifiers.NormaliseRegistration(request.RegistrationNumber ?? string.Empty);
        return
        [
            .. (request.History ?? [])
                .Where(earlier => JevVerifiers.NormaliseRegistration(earlier.RegistrationNumber ?? string.Empty) is var its
                    && (its.Length == 0 || its == car))
                .TakeLast(Most)
                .Select(earlier => earlier with { Question = Clean(earlier.Question, request.RegistrationNumber) })
        ];
    }

    /// <summary>One line for the AI: the words, the topic, and which of <paramref name="known"/> the answer showed.</summary>
    internal static string Describe(EarlierQuestion earlier, IEnumerable<string> known)
    {
        // "source.1" is another passage in each answer, so it says nothing here.
        var shown = known.Where(id => !AnswerFacts.IsSource(id) && earlier.FactIds?.Contains(id) == true);
        var about = string.Join("; ", new[]
        {
            earlier.Topic is { } topic ? $"topic: {topic.ToString().ToLowerInvariant()}" : null,
            string.Join(", ", shown) is { Length: > 0 } ids ? $"showed: {ids}" : null
        }.OfType<string>());
        return about.Length == 0 ? earlier.Question : $"{earlier.Question} ({about})";
    }

    /// <summary>The numbered lines for the AI that sorts the question. Number 1 is the oldest.</summary>
    internal static string List(IReadOnlyList<EarlierQuestion> earlier) => string.Join("\n", earlier.Select((question, index) =>
        string.Create(CultureInfo.InvariantCulture, $"{index + 1}. {Describe(question, AnswerFacts.AllIds)}")));

    private static string Clean(string question, string? registrationNumber)
    {
        // Without these two, no words can close the tag that they are in.
        var line = RecordText.Clean(question).Replace('<', ' ').Replace('>', ' ');
        var hidden = PromptPrivacy.RedactRegistration(line, registrationNumber);
        return hidden.Length > MostSentCharacters ? hidden[..MostSentCharacters] : hidden;
    }
}
