using System.Text.RegularExpressions;
using Kerbside.Core.Models;
using Kerbside.Core.Rag;

namespace Kerbside.Agents.Harness;

public enum SellerStatus
{
    /// <summary>Nothing suggests a private sale, so the normal checks run.</summary>
    NotPrivate,

    /// <summary>The person chose Private as the seller type.</summary>
    Private,

    /// <summary>The message mentions a private sale and nothing confirms who sold the vehicle.</summary>
    Unclear
}

/// <summary>
/// Decides whether dealer remedies may be mentioned at all (#53). Consumer Rights Act 2015 s.3(1) covers
/// a trader supplying a consumer, and s.2(2) defines a trader by what they do, not by what they call the
/// sale. So wording alone never settles it: the person is asked instead.
/// </summary>
public static partial class SellerCheck
{
    public const string UnclearExplanation =
        "Your message mentions a private sale, so Kerbside needs to know who sold the vehicle before it can explain your rights or draft a letter. If you bought from a private seller, the Consumer Rights Act 2015 remedies do not apply to a private sale (s.2 and s.3). If the seller was acting as a business, they are a trader even if they call the sale private, and those remedies can apply. To check, enter the dates and seller type in the vehicle's case file, and if the seller is a dealer, say so in your message (for example, \"I bought it from a dealer\").";

    public static readonly RagCitation TraderScopeCitation = new(
        "CRA 2015 s.3",
        "Contracts covered: a trader supplying goods to a consumer",
        "https://www.legislation.gov.uk/ukpga/2015/15/section/3",
        "OGL-3.0");

    // Broad on purpose: a wrong match costs one question, a miss can cost a false legal claim.
    // The lookaheads drop everyday uses that say nothing about who sold the vehicle.
    [GeneratedRegex(
        @"\bprivately\b|(?<!\bin\s+)\bprivate\b(?!\s+(plates?|number|reg|registration|hire|parking|car\s+park|road|drive|driveway|land|message|garage|mechanic|invoice|owners?)\b)|\b(from|by|to)\s+((a|an|the|my|its|their)\s+)?private\s+owners?\b",
        RegexOptions.IgnoreCase)]
    private static partial Regex PrivateSaleRegex();

    // The buyer selling their own previous car privately says nothing about this purchase.
    [GeneratedRegex(@"\b(i|we)\s+((have|had)\s+)?(sold|sell)\b[^.,;!?]*\bprivately\b", RegexOptions.IgnoreCase)]
    private static partial Regex BuyersOwnSaleRegex();

    // Each branch states that the seller is a dealer. A mention of a dealer alone never counts.
    [GeneratedRegex(
        @"\b(letters?|emails?|write|complain|complaint)\s+to\s+(the|my|a)\s+((used\s+)?car\s+)?(dealer|dealership|trader)\b" +
        @"|(?<!\b(not|never|no|\w+n't)\s+(\w+\s+){0,2})\b(bought|purchased|got)\s+((it|this|the\s+(car|vehicle))\s+)?from\s+(a|the|my)\s+((used\s+)?car\s+)?(dealer|dealership|trader)\b" +
        @"|\bseller\s+(is|was)\s+((actually|really)\s+)?a\s+((used\s+)?car\s+)?(dealer|trader)\b" +
        @"|(?<!\bmain\s+)\b(dealer|dealership|trader)\s+(who\s+)?((now|still)\s+)?(claims?|claimed|says?|said|insists?|insisted|calls?|called)\s+([^.!?]*\b(it|this|the\s+sale)\s+(is|was)\s+(a\s+)?|(it|this|the\s+sale)\s+(a\s+)?|[^.!?]*\bcalls\s+(it|this)\s+(a\s+)?)private\b",
        RegexOptions.IgnoreCase)]
    private static partial Regex DealerConfirmedRegex();

    /// <summary>True for passages about rights against a trader or lender.</summary>
    public static bool IsBuyerRightsSource(string sectionRef) =>
        sectionRef.StartsWith("CRA ", StringComparison.Ordinal) ||
        sectionRef.StartsWith("CCA ", StringComparison.Ordinal) ||
        sectionRef.StartsWith("CCR ", StringComparison.Ordinal) ||
        sectionRef == "PLAYBOOK-01";

    /// <summary>True when the message suggests this vehicle came from a private seller.</summary>
    public static bool MentionsPrivateSale(string? message) =>
        PrivateSaleRegex().IsMatch(BuyersOwnSaleRegex().Replace(Normalise(message), string.Empty));

    public static SellerStatus Check(string? message, CraCheckInput? craInput)
    {
        if (craInput?.SellerType == SellerType.Private)
        {
            return SellerStatus.Private;
        }

        if (!MentionsPrivateSale(message))
        {
            return SellerStatus.NotPrivate;
        }

        // Dealer is the form's default, so it counts only when the message also says so. This lets a buyer
        // whose dealer calls the sale private get past the question.
        return craInput?.SellerType == SellerType.Dealer && DealerConfirmedRegex().IsMatch(Normalise(message))
            ? SellerStatus.NotPrivate
            : SellerStatus.Unclear;
    }

    private static string Normalise(string? message) =>
        (message ?? string.Empty).Replace('\u2019', '\'').Replace('-', ' ');
}
