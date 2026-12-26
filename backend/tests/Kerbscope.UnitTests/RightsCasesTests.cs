using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Core.Models;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

/// <summary>
/// Cases worked out from the Consumer Rights Act 2015 and the Consumer Credit Act 1974 by someone who had
/// not seen the code. Change an expected answer only when the law shows that it is wrong.
/// </summary>
public sealed class RightsCasesTests
{
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    private sealed record RightsCase(
        string Id,
        DateOnly Received,
        DateOnly Fault,
        DateOnly Today,
        SellerType Seller,
        PaymentMethod Payment,
        decimal? Price,
        string Tier,
        DateOnly? LastDayToReject,
        DateOnly? LastDayOfSixMonths,
        CreditCardLiability? Card,
        string Why);

    private static readonly Dictionary<string, RightsCase> Cases = JsonSerializer
        .Deserialize<List<RightsCase>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "rights-cases.json")), Web)!
        .ToDictionary(c => c.Id);

    public static TheoryData<string> Ids => [.. Cases.Keys];

    [Theory]
    [MemberData(nameof(Ids))]
    public void MatchesTheLaw(string id)
    {
        var c = Cases[id];
        CraEligibilityReport Check() =>
            JevVerifiers.VerifyCraEligibility(c.Received, c.Fault, c.Seller, c.Payment, c.Today, c.Price);

        if (c.Tier == "Invalid")
        {
            Assert.Throws<ArgumentOutOfRangeException>(Check);
            return;
        }

        var report = Check();
        var expected = (c.Tier, c.LastDayToReject, c.LastDayOfSixMonths, c.Card);
        var actual = (report.Tier.ToString(), report.LastDayToReject, report.LastDayOfSixMonths, report.CreditCardLiability);
        Assert.True(expected == actual, $"Expected {expected}, but got {actual}. {c.Why}");
    }
}
