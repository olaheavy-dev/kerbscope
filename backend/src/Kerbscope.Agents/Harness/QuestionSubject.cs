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
        a about actually after again all also am an and any anything are as ask at bad badly be because been before being but by
        can cant car cause caused causes cheap cheaper clear come common concerned could cost costly costs dangerous did didnt do
        does doesnt doing done dont drive driving else ever expensive explain first fix fixed fixing for from further get gets go
        going good got had happen happened happens has have he help here hi how i if ill im important in is isnt it its ive just
        keep kind know last legal likely long longer look lot make many matter maybe me mean means might more much must my need
        needs no normal not now of off ok okay on one ones or other please possible price put really repair repaired replace
        replaced reset right safe say same second see serious seriously she should so some something soon sort still stop sure
        tell than thank thanks that thats the their them then there these they thing things think this those to too true
        understand until up urgent us use usual usually very wait want was way we well were what whats when where which who why
        will with without wont worried worry worse would wrong yes yet you your
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);

    public static bool IsIn(string? question) => Word().Matches(question ?? string.Empty)
        .Any(word => !OpenWords.Contains(word.Value.Replace("'", "", StringComparison.Ordinal).Replace("\u2019", "", StringComparison.Ordinal)));

    /// <summary>
    /// The question that says what the linked one is about: itself, or the nearest one before it with a subject. So the
    /// second "is that ..." in a row still knows the fault.
    /// </summary>
    public static EarlierQuestion Of(IReadOnlyList<EarlierQuestion> earlier, int linked)
    {
        for (var i = linked; i >= 0; i--)
        {
            if (IsIn(earlier[i].Question))
            {
                return earlier[i];
            }
        }

        return earlier[linked];
    }

    [GeneratedRegex(@"[\p{L}\p{N}'\u2019]+")]
    private static partial Regex Word();
}
