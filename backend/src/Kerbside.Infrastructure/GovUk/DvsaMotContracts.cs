using System.Globalization;
using System.Text.Json.Serialization;
using Kerbside.Core.Models;

namespace Kerbside.Infrastructure.GovUk;

/// <summary>
/// Wire contracts matching the official GOV.UK DVSA MOT History API v6 JSON payload.
/// Supports both v6 "defects" and legacy "rfrAndComments" arrays.
/// </summary>
public sealed record DvsaMotVehicleDto(
    [property: JsonPropertyName("registration")] string Registration,
    [property: JsonPropertyName("make")] string? Make,
    [property: JsonPropertyName("model")] string? Model,
    [property: JsonPropertyName("firstUsedDate")] string? FirstUsedDate,
    [property: JsonPropertyName("fuelType")] string? FuelType,
    [property: JsonPropertyName("primaryColour")] string? PrimaryColour,
    [property: JsonPropertyName("motTests")] IReadOnlyList<DvsaMotTestDto>? MotTests)
{
    private const double KmToMilesFactor = 0.621371;

    public DvsaMotProfile ToDomain()
    {
        var tests = new List<MotTestRecord>();
        if (MotTests is not null)
        {
            foreach (var test in MotTests)
            {
                if (!TryParseCompletedTimestamp(test.CompletedDate, out var completedDate, out var completedAtUtc))
                {
                    continue;
                }

                // Preserve odometer availability separately so unreadable readings are skipped without hiding valid zero readings.
                var parsedOdometerMiles = ParseOdometerMiles(test.OdometerValue, test.OdometerUnit, test.OdometerResultType);
                var rawDefects = test.Defects ?? test.RfrAndComments ?? [];
                var defects = rawDefects
                    .Where(d => !string.IsNullOrWhiteSpace(d.Text))
                    .Select(d => new MotDefect(
                        Text: d.Text!.Trim(),
                        Severity: NormalizeSeverity(d.Type, d.Dangerous),
                        Zone: ClassifyZone(d.Text!)))
                    .ToList();

                tests.Add(new MotTestRecord(
                    TestNumber: test.MotTestNumber ?? string.Empty,
                    CompletedDate: completedDate,
                    Result: string.IsNullOrWhiteSpace(test.TestResult) ? "UNKNOWN" : test.TestResult.Trim().ToUpperInvariant(),
                    OdometerMiles: parsedOdometerMiles ?? 0,
                    Defects: defects,
                    ExpiryDate: ParseOptionalDate(test.ExpiryDate),
                    OdometerUnit: "mi",
                    OdometerAvailable: parsedOdometerMiles.HasValue,
                    CompletedAtUtc: completedAtUtc));
            }
        }

        // Preserve chronological order by full completion timestamp before callers inspect CompletedDate.
        tests.Sort((a, b) =>
        {
            var aKey = a.CompletedAtUtc ?? new DateTimeOffset(a.CompletedDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc));
            var bKey = b.CompletedAtUtc ?? new DateTimeOffset(b.CompletedDate.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc));
            return aKey.CompareTo(bKey);
        });

        return new DvsaMotProfile(
            RegistrationNumber: Registration,
            Make: Make?.Trim() ?? string.Empty,
            Model: Model?.Trim() ?? string.Empty,
            Tests: tests);
    }

    private static bool TryParseCompletedTimestamp(string? raw, out DateOnly date, out DateTimeOffset? completedAtUtc)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            date = default;
            completedAtUtc = null;
            return false;
        }

        var trimmed = raw.Trim();
        var normalizedDatePrefix = trimmed.Length >= 10
            ? string.Concat(trimmed[..10].Replace('.', '-'), trimmed[10..])
            : trimmed;

        if (DateTimeOffset.TryParse(
                normalizedDatePrefix,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                out var dto))
        {
            date = DateOnly.FromDateTime(dto.UtcDateTime);
            completedAtUtc = dto;
            return true;
        }

        if (normalizedDatePrefix.Length >= 10 &&
            DateOnly.TryParseExact(normalizedDatePrefix[..10], "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date))
        {
            completedAtUtc = null;
            return true;
        }

        date = default;
        completedAtUtc = null;
        return false;
    }

    private static DateOnly? ParseOptionalDate(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var normalized = raw.Trim().Replace('.', '-');
        return DateOnly.TryParseExact(normalized, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            ? d
            : null;
    }

    private static int? ParseOdometerMiles(string? rawValue, string? unit, string? resultType)
    {
        if (!string.IsNullOrWhiteSpace(resultType) &&
            !string.Equals(resultType, "READ", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (!int.TryParse(rawValue, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) || parsed < 0)
        {
            return null;
        }

        if (string.Equals(unit, "km", StringComparison.OrdinalIgnoreCase))
        {
            return (int)Math.Round(parsed * KmToMilesFactor, MidpointRounding.AwayFromZero);
        }

        return parsed;
    }

    private static string NormalizeSeverity(string? type, bool? dangerous)
    {
        if (dangerous == true) return "DANGEROUS";
        return string.IsNullOrWhiteSpace(type) ? "ADVISORY" : type.Trim().ToUpperInvariant();
    }

    public static string ClassifyZone(string defectText)
    {
        var lower = defectText.ToLowerInvariant();
        var hasFront = lower.Contains("front", StringComparison.Ordinal);
        var hasRear = lower.Contains("rear", StringComparison.Ordinal);
        var axle = hasFront && !hasRear ? "front" : hasRear && !hasFront ? "rear" : null;

        var hasLeft = lower.Contains("nearside", StringComparison.Ordinal) ||
                      lower.Contains("n/s", StringComparison.Ordinal) ||
                      lower.Contains("left", StringComparison.Ordinal);
        var hasRight = lower.Contains("offside", StringComparison.Ordinal) ||
                       lower.Contains("o/s", StringComparison.Ordinal) ||
                       lower.Contains("right", StringComparison.Ordinal);
        var side = hasLeft && !hasRight ? "left" : hasRight && !hasLeft ? "right" : null;

        if (lower.Contains("brake", StringComparison.Ordinal) || lower.Contains("disc", StringComparison.Ordinal) || lower.Contains("pad", StringComparison.Ordinal))
        {
            return (axle, side) switch
            {
                (not null, not null) => $"{axle}_{side}_brake",
                (not null, null) => $"{axle}_brakes",
                _ => "brakes"
            };
        }
        if (lower.Contains("suspension", StringComparison.Ordinal) || lower.Contains("wishbone", StringComparison.Ordinal) || lower.Contains("coil spring", StringComparison.Ordinal) || lower.Contains("shock absorber", StringComparison.Ordinal))
        {
            return (axle, side) switch
            {
                (not null, not null) => $"{axle}_{side}_suspension",
                (not null, null) => $"{axle}_suspension",
                _ => "suspension"
            };
        }
        if (lower.Contains("sill", StringComparison.Ordinal) || lower.Contains("corrosion", StringComparison.Ordinal) || lower.Contains("subframe", StringComparison.Ordinal) || lower.Contains("chassis", StringComparison.Ordinal))
        {
            return "chassis_underbody";
        }
        if (lower.Contains("tyre", StringComparison.Ordinal) || lower.Contains("wheel", StringComparison.Ordinal))
        {
            return "tyres";
        }
        if (lower.Contains("exhaust", StringComparison.Ordinal) || lower.Contains("dpf", StringComparison.Ordinal) || lower.Contains("emission", StringComparison.Ordinal))
        {
            return "exhaust_emissions";
        }

        return "general";
    }
}

public sealed record DvsaMotTestDto(
    [property: JsonPropertyName("completedDate")] string? CompletedDate,
    [property: JsonPropertyName("testResult")] string? TestResult,
    [property: JsonPropertyName("expiryDate")] string? ExpiryDate,
    [property: JsonPropertyName("odometerValue")] string? OdometerValue,
    [property: JsonPropertyName("odometerUnit")] string? OdometerUnit,
    [property: JsonPropertyName("odometerResultType")] string? OdometerResultType,
    [property: JsonPropertyName("motTestNumber")] string? MotTestNumber,
    [property: JsonPropertyName("defects")] IReadOnlyList<DvsaMotDefectDto>? Defects,
    [property: JsonPropertyName("rfrAndComments")] IReadOnlyList<DvsaMotDefectDto>? RfrAndComments);

public sealed record DvsaMotDefectDto(
    [property: JsonPropertyName("text")] string? Text,
    [property: JsonPropertyName("type")] string? Type,
    [property: JsonPropertyName("dangerous")] bool? Dangerous);

public sealed record DvsaOAuthTokenResponseDto(
    [property: JsonPropertyName("access_token")] string AccessToken,
    [property: JsonPropertyName("expires_in")] int ExpiresInSeconds,
    [property: JsonPropertyName("token_type")] string? TokenType);
