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
                if (!TryParseCompletedDate(test.CompletedDate, out var completedDate))
                {
                    continue;
                }

                // Skip unreadable or missing odometers from mileage progression to avoid false clocking alerts.
                var odometerMiles = ParseOdometerMiles(test.OdometerValue, test.OdometerUnit, test.OdometerResultType);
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
                    OdometerMiles: odometerMiles,
                    Defects: defects,
                    ExpiryDate: ParseOptionalDate(test.ExpiryDate),
                    OdometerUnit: "mi"));
            }
        }

        return new DvsaMotProfile(
            RegistrationNumber: Registration,
            Make: Make?.Trim() ?? string.Empty,
            Model: Model?.Trim() ?? string.Empty,
            Tests: tests);
    }

    private static bool TryParseCompletedDate(string? raw, out DateOnly result)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            result = default;
            return false;
        }

        var trimmed = raw.Trim();
        if (trimmed.Length >= 10)
        {
            var datePart = trimmed[..10].Replace('.', '-');
            if (DateOnly.TryParseExact(datePart, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out result))
            {
                return true;
            }
        }

        if (DateTimeOffset.TryParse(trimmed, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var dto))
        {
            result = DateOnly.FromDateTime(dto.UtcDateTime);
            return true;
        }

        result = default;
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

    private static int ParseOdometerMiles(string? rawValue, string? unit, string? resultType)
    {
        if (!string.IsNullOrWhiteSpace(resultType) &&
            !string.Equals(resultType, "READ", StringComparison.OrdinalIgnoreCase))
        {
            return 0;
        }

        if (!int.TryParse(rawValue, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) || parsed < 0)
        {
            return 0;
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
        if (lower.Contains("brake", StringComparison.Ordinal) || lower.Contains("disc", StringComparison.Ordinal) || lower.Contains("pad", StringComparison.Ordinal))
        {
            return "front_left_brake";
        }
        if (lower.Contains("suspension", StringComparison.Ordinal) || lower.Contains("wishbone", StringComparison.Ordinal) || lower.Contains("coil spring", StringComparison.Ordinal) || lower.Contains("shock absorber", StringComparison.Ordinal))
        {
            return "front_left_suspension";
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
