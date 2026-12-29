using System.Globalization;
using Kerbscope.Core.Verifiers;

namespace Kerbscope.UnitTests;

public sealed class FirstMotDateTests
{
    private static readonly DateOnly Today = new(2026, 12, 29);

    private static DateOnly Day(string value) => DateOnly.ParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    [Theory]
    [InlineData("9999-12-31")]
    [InlineData("0001-01-01")]
    [InlineData("1900-01-01")]
    [InlineData("2026-08-31")]
    [InlineData("2031-10-01")]
    public void ADateThatCannotBeTrue_CountsAsMissing(string date) =>
        Assert.Null(FirstMotDate.Check(Day(date), "2026-09", Today));

    [Theory]
    [InlineData("2026-09-01")] // A taxi in Northern Ireland, from its first use.
    [InlineData("2027-09-10")] // A taxi in Great Britain, after one year.
    [InlineData("2029-09-10")] // A car in Great Britain, after three years.
    [InlineData("2030-09-10")] // A car in Northern Ireland, after four years.
    [InlineData("2031-09-30")] // The last day that we accept.
    public void ADateThatCanBeTrue_IsKept(string date) =>
        Assert.Equal(Day(date), FirstMotDate.Check(Day(date), "2026-09", Today));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("2026-13")]
    [InlineData("9999-12")]
    public void WithNoMonthThatWeCanUse_TheDateIsMeasuredFromToday(string? month)
    {
        Assert.Equal(new DateOnly(2027, 2, 15), FirstMotDate.Check(new DateOnly(2027, 2, 15), month, Today));
        Assert.Null(FirstMotDate.Check(DateOnly.MaxValue, month, Today));
        Assert.Null(FirstMotDate.Check(DateOnly.MinValue, month, Today));
        Assert.Null(FirstMotDate.Check(null, month, Today));
    }
}
