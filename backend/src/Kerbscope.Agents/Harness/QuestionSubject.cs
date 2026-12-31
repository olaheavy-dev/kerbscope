using System.Text.RegularExpressions;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// Whether a question says what it is about. "Is that serious?" does not, so an earlier question has to. The AI can link
/// the wrong one, so only a question with no subject of its own may take one from there.
/// </summary>
internal static partial class QuestionSubject
{
    /// <summary>
    /// The words that say nothing about the subject. Any other word is a subject. So a word that is missing here only means
    /// that a follow-up gets what it gets alone, never the facts of another subject.
    /// </summary>
    private static readonly HashSet<string> OpenWords = new(
        """
        a about actually after again all also am an and any anything are as ask at bad badly be because been
        before being big but by can cant cause caused causes cheap cheaper clear code come common concerned cost
        costly costs could dangerous did didnt do does doesnt doing done dont drive driving easily easy else
        ever expensive explain fault first fix fixed fixing for from further get gets go going good got had
        happen happened happens has have he help here hi how i if ignore ill im important in is isnt issue it
        its ive job just keep kind know last legal likely long longer look lot make many matter maybe me mean
        means might more much must my need needs no normal not now of off ok okay on one ones or other pass
        please possible problem put really repair repaired replace replaced reset right safe same say second see
        serious seriously she should small so some something soon sort still stop sure tell than thank thanks
        that thats the their them then there these they thing things think this those to too true understand
        until up urgent us use usual usually very wait want was way we well were what whats when where which who
        why will with without wont worried worry worse would wrong yes yet you your
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);

    /// <summary>The words that point to something said before, or to the open car.</summary>
    private static readonly HashSet<string> PointingWords = new(
        ["it", "its", "that", "thats", "this", "these", "those", "they", "them"], StringComparer.OrdinalIgnoreCase);

    public static bool IsIn(string? question) => Words(question).Any(word => !OpenWords.Contains(word));

    /// <summary>"Is that dangerous?" does. "Anything dangerous?" does not.</summary>
    public static bool PointsBack(string? question) => Words(question).Any(PointingWords.Contains);

    private static IEnumerable<string> Words(string? question) => Word().Matches(question ?? string.Empty)
        .Select(word => word.Value.Replace("'", "", StringComparison.Ordinal).Replace("\u2019", "", StringComparison.Ordinal));

    [GeneratedRegex(@"[\p{L}\p{N}'\u2019]+")]
    private static partial Regex Word();
}
