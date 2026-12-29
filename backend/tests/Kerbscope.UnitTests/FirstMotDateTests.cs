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
        Assert.Null(FirstMotDate.Check(Day(date), "2026-09", 2026, Today));

    [Theory]
    [InlineData("2026-09-01")] // A taxi in Northern Ireland, from its first use.
    [InlineData("2027-09-10")] // A taxi in Great Britain, after one year.
    [InlineData("2029-09-10")] // A car in Great Britain, after three years.
    [InlineData("2030-09-10")] // A car in Northern Ireland, after four years.
    [InlineData("2031-09-30")] // The last day that we accept.
    public void ADateThatCanBeTrue_IsKept(string date) =>
        Assert.Equal(Day(date), FirstMotDate.Check(Day(date), "2026-09", 2026, Today));

    /// <summary>Section 47 of the Road Traffic Act 1988: three years from the last day of the year it was made.</summary>
    [Theory]
    [InlineData("2025-12-31", true)]
    [InlineData("2025-11-30", false)]
    [InlineData("1900-01-01", false)]
    public void ACarUsedAbroadFirst_CanBeDueBeforeItWasRegisteredHere(string date, bool isKept) =>
        Assert.Equal(isKept ? Day(date) : null, FirstMotDate.Check(Day(date), "2026-09", 2022, Today));

    [Theory]
    [InlineData("2019-05-01", true)]
    [InlineData("2015-12-31", false)]
    public void WithNoMonth_ADateCanGoBackToTheYearTheCarWasMade(string date, bool isKept) =>
        Assert.Equal(isKept ? Day(date) : null, FirstMotDate.Check(Day(date), null, 2016, Today));

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(9999)]
    public void AYearThatCannotBeTrue_IsNotUsed(int year)
    {
        Assert.Null(FirstMotDate.Check(new DateOnly(1900, 1, 1), null, year, Today));
        Assert.Null(FirstMotDate.Check(new DateOnly(2026, 8, 31), "2026-09", year, Today));
    }

    /// <summary>The page compares whole months too, so both agree on 29 February.</summary>
    [Fact]
    public void WithNoMonthAndNoYear_WholeMonthsCount()
    {
        var leapDay = new DateOnly(2028, 2, 29);
        Assert.Equal(new DateOnly(2023, 2, 1), FirstMotDate.Check(new DateOnly(2023, 2, 1), null, null, leapDay));
        Assert.Null(FirstMotDate.Check(new DateOnly(2023, 1, 31), null, null, leapDay));
        Assert.Equal(new DateOnly(2033, 2, 28), FirstMotDate.Check(new DateOnly(2033, 2, 28), null, null, leapDay));
        Assert.Null(FirstMotDate.Check(new DateOnly(2033, 3, 1), null, null, leapDay));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("2026-13")]
    [InlineData("9999-12")]
    public void WithNoMonthThatWeCanUse_TheDateIsMeasuredFromToday(string? month)
    {
        Assert.Equal(new DateOnly(2027, 2, 15), FirstMotDate.Check(new DateOnly(2027, 2, 15), month, null, Today));
        Assert.Null(FirstMotDate.Check(DateOnly.MaxValue, month, null, Today));
        Assert.Null(FirstMotDate.Check(DateOnly.MinValue, month, null, Today));
        Assert.Null(FirstMotDate.Check(null, month, null, Today));
    }
}
