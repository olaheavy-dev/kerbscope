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

    /// <summary>Without a usable month of registration, the date must be within the same years of today.</summary>
    public static DateOnly? Check(DateOnly? date, string? monthOfFirstRegistration, DateOnly today)
    {
        var hasMonth = DateOnly.TryParseExact(
            monthOfFirstRegistration, "yyyy-MM", CultureInfo.InvariantCulture, DateTimeStyles.None, out var month) && month <= today;
        var earliest = hasMonth ? month : today.AddYears(-MostYears);
        // The month has no day, so all of the last month counts.
        var latest = hasMonth ? month.AddYears(MostYears).AddMonths(1).AddDays(-1) : today.AddYears(MostYears);
        return date >= earliest && date <= latest ? date : null;
    }
}
