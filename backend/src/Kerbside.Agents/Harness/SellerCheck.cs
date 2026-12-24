using System.Text.RegularExpressions;
using Kerbside.Core.Models;
using Kerbside.Core.Rag;

namespace Kerbside.Agents.Harness;

internal enum SellerStatus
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
internal static partial class SellerCheck
{
    public const string UnclearExplanation =
        "Your message mentions a private sale, so Kerbside needs to know who sold the vehicle before it can explain your rights or draft a letter. If you bought from a private seller, the Consumer Rights Act 2015 remedies do not apply to a private sale (s.2 and s.3). If the seller was acting as a business, they are a trader even if they call the sale private, and those remedies can apply. To check, enter the dates and seller type in the vehicle's case file, and say in your message if the seller is a dealer.";

    public static readonly RagCitation TraderScopeCitation = new(
        "CRA 2015 s.3",
        "Contracts covered: a trader supplying goods to a consumer",
        "https://www.legislation.gov.uk/ukpga/2015/15/section/3",
        "OGL-3.0");

    [GeneratedRegex(
        @"\bprivate[\s-]+(sales?|sellers?|individuals?|owners?|persons?|party)\b|\b(buy|buying|bought|purchased?|sell|selling|sold)\b.{0,40}\bprivately\b",
        RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex PrivateSaleRegex();

    [GeneratedRegex(@"\b(dealers?|dealerships?|traders?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex DealerRegex();

    [GeneratedRegex(@"\b(not|isn't|wasn't|never)\s+(from\s+)?(a|an|the)?\s*(car\s+)?(dealer|dealership|trader)\b", RegexOptions.IgnoreCase)]
    private static partial Regex NotADealerRegex();

    public static SellerStatus Check(string? message, CraCheckInput? craInput)
    {
        if (craInput?.SellerType == SellerType.Private)
        {
            return SellerStatus.Private;
        }

        var text = (message ?? string.Empty).Replace('\u2019', '\'');
        if (!PrivateSaleRegex().IsMatch(text))
        {
            return SellerStatus.NotPrivate;
        }

        // "The dealer claims it was a private sale" with Dealer chosen: both agree, so carry on.
        var dealerConfirmed = craInput?.SellerType == SellerType.Dealer &&
            DealerRegex().IsMatch(text) &&
            !NotADealerRegex().IsMatch(text);
        return dealerConfirmed ? SellerStatus.NotPrivate : SellerStatus.Unclear;
    }
}
