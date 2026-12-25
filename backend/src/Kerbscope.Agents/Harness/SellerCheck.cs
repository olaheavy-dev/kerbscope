using System.Text.RegularExpressions;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;

namespace Kerbscope.Agents.Harness;

public enum SellerStatus
{
    /// <summary>The person chose Dealer, or nothing suggests a private sale, so the normal checks run.</summary>
    NotPrivate,

    /// <summary>The person chose Private as the seller type.</summary>
    Private,

    /// <summary>The message mentions a private sale and no seller type is chosen.</summary>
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
        "Your message mentions a private sale, so Kerbscope needs to know who sold the vehicle before it can explain your rights or draft a letter. If you bought from a private seller, the Consumer Rights Act 2015 remedies do not apply to a private sale (s.2 and s.3). If the seller was acting as a business, they are a trader even if they call the sale private, and those remedies can apply. To check, enter the dates and choose the seller type in the vehicle's case file.";

    public static readonly RagCitation TraderScopeCitation = new(
        "CRA 2015 s.3",
        "Contracts covered: a trader supplying goods to a consumer",
        "https://www.legislation.gov.uk/ukpga/2015/15/section/3",
        "OGL-3.0");

    // Broad on purpose: a wrong match costs one question, a miss can cost a false legal claim.
    // The lookaheads drop everyday uses that say nothing about who sold the vehicle.
    [GeneratedRegex(
        @"\bprivately\b" +
        @"|(?<!\bin\s+)\bprivate\b(?!\s+(plates?|number|reg|registration|hire|parking|car\s+park|road|drive|driveway|land|message|garage|mechanic|invoice|owners?)\b)" +
        @"|\bin\s+private\s+(sales?|sellers?)\b" +
        @"|\b(from|by|to)\s+((a|an|the|my|its|their)\s+)?private\s+owners?\b" +
        @"|\bprivate\s+owners?\s+(who\s+)?(sold|sells|selling)\b",
        RegexOptions.IgnoreCase)]
    private static partial Regex PrivateSaleRegex();

    /// <summary>True for passages about rights against a trader or lender.</summary>
    public static bool IsBuyerRightsSource(string sectionRef) =>
        sectionRef.StartsWith("CRA ", StringComparison.Ordinal) ||
        sectionRef.StartsWith("CCA ", StringComparison.Ordinal) ||
        sectionRef.StartsWith("CCR ", StringComparison.Ordinal) ||
        sectionRef == "PLAYBOOK-01";

    /// <summary>True when the message suggests this vehicle came from a private seller.</summary>
    public static bool MentionsPrivateSale(string? message) =>
        PrivateSaleRegex().IsMatch((message ?? string.Empty).Replace('-', ' '));

    /// <summary>
    /// A chosen seller type always decides. Working it out from the message failed three reviews, so
    /// the message is used only to notice that nobody has chosen yet.
    /// </summary>
    public static SellerStatus Check(string? message, CraCheckInput? craInput) => craInput?.SellerType switch
    {
        SellerType.Private => SellerStatus.Private,
        SellerType.Dealer => SellerStatus.NotPrivate,
        _ => MentionsPrivateSale(message) ? SellerStatus.Unclear : SellerStatus.NotPrivate
    };
}
