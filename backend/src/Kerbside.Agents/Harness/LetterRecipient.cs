using System.Text.RegularExpressions;

namespace Kerbside.Agents.Harness;

/// <summary>
/// The dealer letter says "I bought this vehicle from you", so it must not go to a garage, the DVLA or an
/// ombudsman. A wrong match gives a neutral draft with blanks to fill in, never a false statement.
/// </summary>
public static partial class LetterRecipient
{
    private const string Lead = @"\b(to|with|email|message|tell|contact|write|send|complain about)\s+((the|my|a|an|our|this|local|main|used|car|motor|financial|vehicle|mot|test)\s+)*";

    [GeneratedRegex(Lead + @"(dealers?|dealership|sellers?|trader|lender|finance (company|provider))\b", RegexOptions.IgnoreCase)]
    private static partial Regex ToDealerRegex();

    [GeneratedRegex(Lead + @"(dvla|dvsa|ombudsman|tester|station|cent(re|er)|garage|mechanic|insurers?|insurance company|council|police|trading standards|citizens advice)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ToSomeoneElseRegex();

    [GeneratedRegex(@"\b(dvla|dvsa|ombudsman|insurers?|insurance|council|police|trading standards)\b", RegexOptions.IgnoreCase)]
    private static partial Regex NamesABodyRegex();

    [GeneratedRegex(@"\b(dealers?|dealership|sellers?|trader|lender|finance|reject\w*|refund\w*|sold me|sold it|bought (it|the car|this car|my car) from)\b", RegexOptions.IgnoreCase)]
    private static partial Regex AboutThePurchaseRegex();

    /// <summary>True when the letter is for someone other than the dealer or lender.</summary>
    public static bool IsSomeoneElse(string? message)
    {
        var text = message ?? string.Empty;
        if (ToDealerRegex().IsMatch(text))
        {
            return false;
        }

        // A garage can be the seller: "write to the garage that sold me the car".
        var aboutThePurchase = AboutThePurchaseRegex().IsMatch(text);
        return NamesABodyRegex().IsMatch(text)
            ? ToSomeoneElseRegex().IsMatch(text) || !aboutThePurchase
            : ToSomeoneElseRegex().IsMatch(text) && !aboutThePurchase;
    }
}
