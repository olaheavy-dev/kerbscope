using System.Text.RegularExpressions;
using Kerbscope.Core.Rag;

namespace Kerbscope.Agents.Harness;

/// <summary>
/// Whether a question says what it is about. "Is that serious?" does not, so an earlier question has to.
/// </summary>
internal static partial class QuestionSubject
{
    /// <summary>
    /// The words that say nothing about the subject. Any other word is a subject.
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

    /// <summary>
    /// What a person asks about a thing that they do not name again: is it dangerous, may I drive on, what does it mean, what
    /// does it cost. A missing word only leaves out an earlier fact. A word too many can show the wrong one, so keep out all
    /// that can be a subject: a part, "MOT", "fail", money, the seller, and "good" or "legal", which are about the car.
    /// </summary>
    private static readonly HashSet<string> DangerWords = new(
        """
        bad danger dangerous drive driving ignore important safe safely serious seriously urgent worried worry worrying
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);

    private static readonly HashSet<string> OtherAskingWords = new(
        ["cost", "costly", "costs", "expensive", "explain", "fix", "mean", "meaning", "means", "repair"], StringComparer.OrdinalIgnoreCase);

    /// <summary>The small words around them. "Is that ok" and "and that?" ask nothing that we can tell.</summary>
    private static readonly HashSet<string> SmallWords = new(
        """
        a an and are be but can could did do does for happen happens how i if im in is isnt just leave like me now ok okay on
        or please really should so still tell the then to very what whats why will with would you
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// What people say about the reader and the light of a fault code. "Not", "wrong" and "brake" are not here: "it was not
    /// P0420, the brakes fail" is not about the code.
    /// </summary>
    private static readonly HashSet<string> CodeWords = new(
        """
        about again came code codes dash dashboard engine error fault get gets getting got had has have he here hi just light
        management my obd on one reader reads said say saying says scanner she show showed showing shows there theres today up
        warning
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// The rules of the MOT manual that an earlier question can name, with the words that name each. Its short parts also have
    /// words such as "missing", "cut" and "wire", which can be about anything.
    /// </summary>
    private static readonly (string SectionRef, Regex Names)[] MotRules =
    [
        ("MOT 5.2.3", TyreWord()),
        ("MOT 1.1.14", BrakeDiscWord()),
        ("MOT 6.1.1", StructureWord()),
        ("MOT 8.2.2", DieselWord())
    ];

    public static bool IsIn(string? question) => Words(question).Any(word => !OpenWords.Contains(word));

    /// <summary>"Would it fail on that?" does. "Is it stolen?" and "is this insured?" can be about the car.</summary>
    public static bool PointsBack(string? question) =>
        Words(question).Any(word => word.ToLowerInvariant() is "that" or "thats" or "those" or "them" or "they");

    /// <summary>
    /// True for "is that dangerous?", "can I still drive it?" and "dangerous?". Every word has to be in one of the small
    /// lists, one has to ask something, and one has to point back. "Is it stolen?" has a word that is not in them, and "how do
    /// I drive safely?" points at nothing. "That code" is only a fault code.
    /// </summary>
    public static bool OnlyAsksAboutThat(string? question, bool afterAFaultCode)
    {
        string[] words = [.. Words(question)];
        return HasNoSubject(question, afterAFaultCode)
            && words.Any(word => DangerWords.Contains(word) || OtherAskingWords.Contains(word))
            && (words.Length == 1 || words.Any(PointingWords.Contains));
    }

    /// <summary>
    /// True when every word is in the small lists. A question between the earlier one and this one that has any other word may
    /// have started something new, so then nobody knows what "that" is.
    /// </summary>
    public static bool HasNoSubject(string? question, bool afterAFaultCode) =>
        Words(question).All(word => IsAskingWord(word) || (afterAFaultCode && word.Equals("code", StringComparison.OrdinalIgnoreCase)));

    /// <summary>"Reader says P0420. What is it?" With one word that we do not know, "that" can be something else.</summary>
    public static bool IsOnlyAboutItsCode(string question) =>
        Words(question).All(word => (IsAskingWord(word) && !Denials.Contains(word)) || CodeWords.Contains(word) || FaultCode().IsMatch(word));

    private static bool IsAskingWord(string word) =>
        DangerWords.Contains(word) || OtherAskingWords.Contains(word) || SmallWords.Contains(word) || PointingWords.Contains(word);

    /// <summary>A rule of the MOT manual can answer these. It says nothing about a cost.</summary>
    public static bool AsksAboutDanger(string? question) => Words(question).Any(DangerWords.Contains);

    /// <summary>The one rule that a question names. Null for none, and for two, because nobody knows which one "that" is.</summary>
    public static string? MotRuleIn(string question) =>
        MotRules.Where(rule => rule.Names.IsMatch(question)).ToArray() is [var only] ? only.SectionRef : null;

    /// <summary>
    /// Our own word for the part of a rule that the question names (#539), such as "lump". Null when it has none, or one word
    /// that we do not know: "tyre, and the airbag light is on" can be about the light.
    /// </summary>
    public static string? NamedIn(string question, IReadOnlyList<ShortPart> parts) =>
        ShortPart.Named(question, parts, KnownWords) is [var part, ..]
            ? part.UseFor.Where(word => Regex.IsMatch(question, $@"\b{Regex.Escape(word)}\b", RegexOptions.IgnoreCase)).MaxBy(word => word.Length)
                ?? MotRules.Select(rule => rule.Names.Match(question)).First(match => match.Success).Value
            : null;

    /// <summary>"There is no lump", "ignore the lump", and a lump that somebody has repaired.</summary>
    private static readonly HashSet<string> Denials = new(
        ["ignore", "no", "not", "without", "isnt", "dont", "doesnt", "didnt", "cant", "wont", "never", "fixed", "repaired", "replaced"], StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Whether a text written out again says "no" where the person did (#673): "no lump, just worn" is no search for a lump.
    /// It looks at words only, so it also refuses good texts, such as one after "no, a dealer sold it". Then the question is
    /// searched as typed. It cannot tell which thing a "no" belongs to.
    /// </summary>
    public static bool KeepsTheDenials(string written, IEnumerable<string> said)
    {
        var persons = said.Select(DenialIn).DefaultIfEmpty(Denial.None).Max();
        var texts = DenialIn(written);
        return texts >= persons && !(texts == Denial.Says && persons == Denial.None);
    }

    private enum Denial
    {
        None,
        /// <summary>"The lump was repaired" can mean that there is none now.</summary>
        CanMean,
        Says
    }

    private static Denial DenialIn(string question)
    {
        var text = NoDenial().Replace(Apostrophe().Replace(question, "'"), " ");
        string[] words = [.. Words(text)];
        return words.Any(word => NotWords.Contains(word) || NotEnding().IsMatch(word)) ? Denial.Says
            : words.Any(DoneWords.Contains) ? Denial.CanMean
            : Denial.None;
    }

    private static readonly HashSet<string> NotWords = new(
        ["no", "nope", "not", "without", "never", "none", "nobody", "nothing", "neither", "nor", "cannot", "lack", "lacks", "lacking"],
        StringComparer.OrdinalIgnoreCase);

    private static readonly HashSet<string> DoneWords = new(
        ["ignore", "ignoring", "gone", "fixed", "repaired", "replaced"], StringComparer.OrdinalIgnoreCase);

    [GeneratedRegex(@"^(?:is|are|was|were|do|does|did|has|have|had|ca|could|wo|would|should|must|might|need|ai)nt$", RegexOptions.IgnoreCase)]
    private static partial Regex NotEnding();

    /// <summary>Every sign that a keyboard or another app writes in "isn't", and the space of "isn t".</summary>
    [GeneratedRegex("[\u2018\u2019\u02BC\u2032\uFF07\u00B4`]|(?<=n) (?=t\\b)", RegexOptions.IgnoreCase)]
    private static partial Regex Apostrophe();

    /// <summary>"Is that a fail or not?" and "that's a fail, isn't it?" deny nothing. The comma has to be there: "the lump isn't there" does deny.</summary>
    [GeneratedRegex(@"\bor not\s*(?=[?.!,]|$)|,\s*[a-z]+n'?t (?:it|that|they|this|there|he|she|you|i)\s*(?=[?.!]|$)", RegexOptions.IgnoreCase)]
    private static partial Regex NoDenial();

    /// <summary>"Is it a fail?" names no other part.</summary>
    private static readonly HashSet<string> KnownWords = [.. OpenWords.Except(Denials), "fail", "failed", "failing", "fails", "failure"];

    private static IEnumerable<string> Words(string? question) => Word().Matches(question ?? string.Empty)
        .Select(word => word.Value.Replace("'", "", StringComparison.Ordinal).Replace("\u2019", "", StringComparison.Ordinal));

    [GeneratedRegex(@"^[PBCU]\d{4}$", RegexOptions.IgnoreCase)]
    private static partial Regex FaultCode();

    [GeneratedRegex(@"\btyres?\b", RegexOptions.IgnoreCase)]
    private static partial Regex TyreWord();

    [GeneratedRegex(@"\bbrake (?:disc|drum)s?\b", RegexOptions.IgnoreCase)]
    private static partial Regex BrakeDiscWord();

    [GeneratedRegex(@"\b(?:chassis|sills?|sub[ -]?frames?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex StructureWord();

    [GeneratedRegex(@"\b(?:dpf|diesel|particulate)\b", RegexOptions.IgnoreCase)]
    private static partial Regex DieselWord();

    [GeneratedRegex(@"[\p{L}\p{N}'\u2019]+")]
    private static partial Regex Word();
}
