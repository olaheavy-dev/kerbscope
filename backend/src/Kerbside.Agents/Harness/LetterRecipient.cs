using System.Text.RegularExpressions;

namespace Kerbside.Agents.Harness;

public enum LetterRecipient
{
    /// <summary>The dealer, seller or lender, or nobody is named.</summary>
    Dealer,

    /// <summary>Clearly not the dealer: the DVLA, an insurer, a garage.</summary>
    SomeoneElse,

    /// <summary>A name or person that Kerbside does not recognise.</summary>
    Unknown
}

/// <summary>
/// Reads who a letter is for. The dealer letter says "I bought this vehicle from you", so it must not go
/// to anyone else. Only the request itself counts ("a letter to X"), not other people the message mentions.
/// </summary>
public static partial class LetterRecipientReader
{
    // A new clause starts at punctuation or at one of these words, so "draft a letter and say I will go
    // to the ombudsman" is not a letter to the ombudsman.
    [GeneratedRegex(@"[.,;:!?\n]+|\b(?:and|saying|say|because|but|about|if|that|who|which|where|when|after|for)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ClauseBreakRegex();

    [GeneratedRegex(@"\b(letters?|e-?mails?|messages?|writ(e|ing)|draft|complain|complaint|reply|respond|escalate|appeal|request|note)\b", RegexOptions.IgnoreCase)]
    private static partial Regex LetterWordRegex();

    // "I got a letter from the DVLA" is not a request.
    [GeneratedRegex(@"\b(draft|write|writing|compose|put together|prepare|create|generate|make|do|give me|send|e-?mail|message|reply|respond|escalate|complain|word|need|want|like|have|take)\b|^\s*(an?\s+|formal\s+|strong\s+|rejection\s+|complaint\s+)*(letter|e-?mail)\b", RegexOptions.IgnoreCase)]
    private static partial Regex RequestRegex();

    [GeneratedRegex(@"\bto\s+(?<who>[^\s].*?)(?=\s+to\s|$)", RegexOptions.IgnoreCase)]
    private static partial Regex ToRegex();

    [GeneratedRegex(@"\b(e-?mail|message|contact|tell|send|write)\s+(?<who>\S.*)$", RegexOptions.IgnoreCase)]
    private static partial Regex DirectRegex();

    [GeneratedRegex(@"^(ask|demand|request|reject|get|send|say|tell|complain|claim|explain|return|cancel|end|stop|dispute|raise|make|give|let|help|start|put|inform|notify|confirm|escalate|challenge|chase|write|e-?mail|message|reply|respond|draft|show|prove|try|go|take|have|be|use|support|record|express|state|contact|compose|create|prepare|formally|do|see)\b", RegexOptions.IgnoreCase)]
    private static partial Regex VerbRegex();

    [GeneratedRegex(@"\b(dealers?|dealer's|dealership|sellers?|trader|vendor|lender|finance (company|provider|firm|house)|motors|car sales|car supermarket|autos|used cars)\b", RegexOptions.IgnoreCase)]
    private static partial Regex DealerRegex();

    [GeneratedRegex(@"\b(dvla|dvsa|ombudsman|tester|test (station|cent(re|er))|mot (station|cent(re|er))|garage|mechanic|insurers?|insurance|warranty|bank|credit card|council|police|trading standards|citizens advice)\b", RegexOptions.IgnoreCase)]
    private static partial Regex SomeoneElseRegex();

    [GeneratedRegex(@"\b(dvla|dvsa|ombudsman|insurance|warranty|council|police)\s+(letter|e-?mail|complaint|appeal)\b|\bcomplain(ing)?\s+about\s+((the|my|a|an|this|that|mot)\s+)*(garage|mechanic|tester|dvla|dvsa|insurer)\b", RegexOptions.IgnoreCase)]
    private static partial Regex OtherLetterRegex();

    [GeneratedRegex(@"\bgarage\s+(that|who|which)\s+sold\b|\bgarage\s+(where\s+)?i\s+bought\b", RegexOptions.IgnoreCase)]
    private static partial Regex GarageIsTheSellerRegex();

    [GeneratedRegex(@"^(him|her|them)\b", RegexOptions.IgnoreCase)]
    private static partial Regex PronounRegex();

    public static LetterRecipient Read(string? message)
    {
        var text = message ?? string.Empty;
        if (GarageIsTheSellerRegex().IsMatch(text))
        {
            return LetterRecipient.Dealer;
        }

        if (OtherLetterRegex().IsMatch(text))
        {
            return LetterRecipient.SomeoneElse;
        }

        var request = ClauseBreakRegex().Split(text)
            .FirstOrDefault(clause => LetterWordRegex().IsMatch(clause) && RequestRegex().IsMatch(clause));
        if (request is null)
        {
            return LetterRecipient.Dealer;
        }

        foreach (Match to in ToRegex().Matches(request))
        {
            var who = to.Groups["who"].Value;
            if (!VerbRegex().IsMatch(who))
            {
                return Recognise(who) ?? LetterRecipient.Unknown;
            }
        }

        // "Email the garage", "send the DVLA a letter", "write him a message". An unknown name counts only
        // with a capital, because "write formal complaint" names nobody.
        if (DirectRegex().Match(request) is { Success: true } direct)
        {
            var who = direct.Groups["who"].Value;
            var isName = char.IsUpper(who[0]) && text.Any(char.IsLower) && !LetterWordRegex().IsMatch(who);
            return Recognise(who) ?? (isName || PronounRegex().IsMatch(who) ? LetterRecipient.Unknown : LetterRecipient.Dealer);
        }

        return LetterRecipient.Dealer;
    }

    // "The dealer's insurer" is an insurer, so the other bodies are tried first.
    private static LetterRecipient? Recognise(string who) =>
        SomeoneElseRegex().IsMatch(who) ? LetterRecipient.SomeoneElse
        : DealerRegex().IsMatch(who) ? LetterRecipient.Dealer
        : null;
}
