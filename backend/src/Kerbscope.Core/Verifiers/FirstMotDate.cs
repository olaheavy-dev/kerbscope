using System.Globalization;

namespace Kerbscope.Core.Verifiers;

/// <summary>Whether a first MOT date can be true. An impossible one counts as missing.</summary>
public static class FirstMotDate
{
    /// <summary>
    /// The latest first MOT is at four years, for a car in Northern Ireland, and a taxi there needs one from
    /// its first use: https://www.nidirect.gov.uk/articles/mot-scheme. The fifth year is our own margin.
    /// firstMot.ts has the same rule for the page: change both together.
    /// </summary>
    private const int MostYears = 5;

    /// <summary>
    /// A car used on roads anywhere before it was registered here is due from three years after the last day
    /// of the year it was made: https://www.legislation.gov.uk/ukpga/1988/52/section/47 (2)(b) and (8).
    /// </summary>
    private const int YearsAfterMade = 3;

    /// <summary>
    /// Whole months count, because DVLA gives no day. Without a usable month of registration, the date can go
    /// back to the year the car was made, and without that year, to the same number of years before today.
    /// </summary>
    public static DateOnly? Check(DateOnly? date, string? monthOfFirstRegistration, int? yearOfManufacture, DateOnly today)
    {
        var hasMonth = DateOnly.TryParseExact(
            monthOfFirstRegistration, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var month) && month <= today;
        var thisMonth = new DateOnly(today.Year, today.Month, 1);
        int? made = yearOfManufacture >= 1900 && yearOfManufacture <= today.Year ? yearOfManufacture : null;

        var earliest = hasMonth ? month : thisMonth.AddYears(-MostYears);
        if (made is { } year)
        {
            var usedAbroadFirst = new DateOnly(year + YearsAfterMade, 12, 1);
            earliest = !hasMonth ? new DateOnly(year, 1, 1) : usedAbroadFirst < month ? usedAbroadFirst : month;
        }

        var latest = (hasMonth ? month : thisMonth).AddYears(MostYears).AddMonths(1).AddDays(-1);
        return date >= earliest && date <= latest ? date : null;
    }
}
