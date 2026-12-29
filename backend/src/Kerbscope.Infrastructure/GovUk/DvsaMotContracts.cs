using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Kerbscope.Core.Models;

namespace Kerbscope.Infrastructure.GovUk;

/// <summary>
/// Wire contracts matching the official GOV.UK DVSA MOT History API v6 JSON payload.
/// Supports both v6 "defects" and legacy "rfrAndComments" arrays.
/// </summary>
public sealed partial record DvsaMotVehicleDto(
    [property: JsonPropertyName("registration")] string Registration,
    [property: JsonPropertyName("make")] string? Make,
    [property: JsonPropertyName("model")] string? Model,
    [property: JsonPropertyName("firstUsedDate")] string? FirstUsedDate,
    [property: JsonPropertyName("fuelType")] string? FuelType,
    [property: JsonPropertyName("primaryColour")] string? PrimaryColour,
    [property: JsonPropertyName("motTests")] IReadOnlyList<DvsaMotTestDto>? MotTests,
    // DVSA's own pages do not describe this field, so any kind of value must not break the answer.
    [property: JsonPropertyName("hasOutstandingRecall")] JsonElement? HasOutstandingRecall = null,
    [property: JsonPropertyName("motTestDueDate")] JsonElement? MotTestDueDate = null)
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
                    .Select(d => d with { Text = RecordText.Clean(d.Text) })
                    .Where(d => d.Text!.Length > 0)
                    .Select(d =>
                    {
                        var severity = NormalizeSeverity(d.Type, d.Dangerous);
                        var note = ReadNote(d.Text!, severity);
                        return new MotDefect(
                            Text: d.Text!,
                            Severity: severity,
                            Zone: note is null ? ClassifyZone(d.Text!) : "general",
                            Note: note);
                    })
                    .ToList();

                tests.Add(new MotTestRecord(
                    TestNumber: RecordText.Clean(test.MotTestNumber),
                    CompletedDate: completedDate,
                    Result: RecordText.Clean(test.TestResult) is { Length: > 0 } result ? result.ToUpperInvariant() : "UNKNOWN",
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
            RegistrationNumber: RecordText.Clean(Registration),
            Make: RecordText.Clean(Make),
            Model: RecordText.Clean(Model),
            Tests: tests,
            Recall: ReadRecall(HasOutstandingRecall),
            FirstUsed: DateOnly.TryParseExact(
                FirstUsedDate?.Trim(), ["yyyy-MM-dd", "yyyy.MM.dd"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var firstUsed)
                ? firstUsed
                : null,
            // Check the original list. An unreadable completed date can hide a test above.
            MotTestDueDate: MotTests is { Count: > 0 } ? null : ReadFirstMotDate(MotTestDueDate));
    }

    private static DateOnly? ReadFirstMotDate(JsonElement? value)
    {
        if (value is not { ValueKind: JsonValueKind.String } date) return null;

        try
        {
            return DateOnly.TryParseExact(date.GetString(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var due)
                ? due
                : null;
        }
        catch (InvalidOperationException)
        {
            // An incomplete Unicode escape can make even a JSON string unreadable.
            return null;
        }
    }

    private static RecallStatus? ReadRecall(JsonElement? value) => value switch
    {
        null or { ValueKind: JsonValueKind.Null or JsonValueKind.Undefined } => null,
        { ValueKind: JsonValueKind.String } text => text.GetString()!.Trim().ToUpperInvariant() switch
        {
            "YES" => RecallStatus.Outstanding,
            "NO" => RecallStatus.NoneOutstanding,
            _ => RecallStatus.Unknown,
        },
        _ => RecallStatus.Unknown,
    };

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
        return RecordText.Clean(type) is { Length: > 0 } label ? label.ToUpperInvariant() : "UNKNOWN";
    }

    /// <summary>
    /// Testers also record notes that are not faults, as advisories. The whole text must be a known kind
    /// of note: "under tray fitted, oil leak" does not match, so a fault is never hidden as a note.
    /// </summary>
    public static TesterNote? ReadNote(string text, string severity)
    {
        if (!string.Equals(severity, "ADVISORY", StringComparison.OrdinalIgnoreCase)) return null;
        var words = text.Trim().Replace('\u2019', '\'');
        if (ItemsRemoved().IsMatch(words)) return TesterNote.Information;
        return ChildSeatFitted().IsMatch(words) || CoversFitted().IsMatch(words) ? TesterNote.PartNotSeen : null;
    }

    [GeneratedRegex(@"^items? removed from driver'?s view prior to test\.?$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ItemsRemoved();

    [GeneratedRegex(@"^(?:(?:nearside|offside|front|rear|centre|both)\s+)*child seats? fitted(?: not allowing full inspection of (?:the )?(?:adult )?(?:seat ?)?belts?)?\.?$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ChildSeatFitted();

    [GeneratedRegex(@"^(?:(?:front|rear|manufacturer'?s'?|manufactures|engine|body|under|and|&)\s+)*(?:under ?)?(?:covers?|trays?)(?:\s+(?:and|&)\s+(?:(?:engine|body|under)\s+)*(?:under ?)?(?:covers?|trays?))*\s+fitted(?:\s+(?:obscuring|restricting|preventing|limiting)(?:\s+(?:full|the|some|inspection|view|of|underside|under ?body|engine|components?|parts?|areas?))+)?\.?$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex CoversFitted();

    /// <summary>
    /// The part of the car the tester's words name. The order matters: each rule runs only when the
    /// ones above it did not match. Anything unclear is "general", which the page lists beside the
    /// car, because a pin on the wrong part is worse than no pin.
    /// </summary>
    public static string ClassifyZone(string defectText)
    {
        var text = defectText.ToLowerInvariant();
        var axle = (FrontWords().IsMatch(text), RearWords().IsMatch(text)) switch
        {
            (true, false) => "front",
            (false, true) => "rear",
            _ => null,
        };
        // "Pulls to the nearside" is where the car goes, not where the fault is. The page reads sides
        // the same way in frontend/src/components/car3d/place.ts: change both together.
        var placeText = Movement().IsMatch(text) ? Direction().Replace(text, "") : text;
        var side = (NearsideWords().IsMatch(placeText), OffsideWords().IsMatch(placeText)) switch
        {
            (true, false) => "left",
            (false, true) => "right",
            _ => null,
        };
        string AtWheel(string one, string many) => (axle, side) switch
        {
            (not null, not null) => $"{axle}_{side}_{one}",
            (not null, null) => $"{axle}_{many}",
            _ => many,
        };

        if (EngineLamp().IsMatch(text)) return "engine_bay";
        if (NoOnePlace().IsMatch(text)) return "general";

        if (Headlamp().IsMatch(text)) return "front_lights";
        if (RearLamp().IsMatch(text)) return axle == "front" ? "front_lights" : "rear_lights";
        if (OtherLamp().IsMatch(text)) return axle == "rear" ? "rear_lights" : "front_lights";
        if (Glass().IsMatch(text)) return axle == "rear" ? "rear_glass" : "windscreen";
        if (side is null && RearWindow().IsMatch(text)) return "rear_glass";
        if (text.Contains("mirror", StringComparison.Ordinal)) return "mirrors";
        // A jacking pad is under the body, not in a brake.
        if (text.Contains("jacking", StringComparison.Ordinal)) return "chassis_underbody";
        if (Brake().IsMatch(text)) return AtWheel("brake", "brakes");

        var isBearing = text.Contains("wheel", StringComparison.Ordinal) &&
                        text.Contains("bearing", StringComparison.Ordinal);
        if (!isBearing && (text.Contains("tyre", StringComparison.Ordinal) ||
                           (text.Contains("wheel", StringComparison.Ordinal) &&
                            !text.Contains("wheel arch", StringComparison.Ordinal))))
        {
            return AtWheel("tyre", "tyres");
        }

        // Before suspension: "sill corroded within 30cm of suspension mounting" is about the sill.
        if (Sill().IsMatch(text)) return "chassis_underbody";
        // Before suspension: "exhaust joint spring" is not a road spring.
        if (ExhaustWords().IsMatch(text)) return "exhaust_emissions";
        if (text.Contains("steering lock", StringComparison.Ordinal)) return "general";
        if (isBearing || Suspension().IsMatch(text) ||
            (SpringOrStrut().IsMatch(text) && !OtherSpring().IsMatch(text)))
        {
            return AtWheel("suspension", "suspension");
        }

        // After suspension: an arm fixed to the sub-frame is still the arm.
        if (Underbody().IsMatch(text)) return "chassis_underbody";

        return Engine().IsMatch(text) ? "engine_bay" : "general";
    }

    [GeneratedRegex(@"\bsills?\b", RegexOptions.CultureInvariant)]
    private static partial Regex Sill();
    [GeneratedRegex(@"\brear (?:window|screen)\b", RegexOptions.CultureInvariant)]
    private static partial Regex RearWindow();
    [GeneratedRegex(@"\b(?:to|towards|too far)\s+(?:the\s+)?(?:left|right|near[\s-]?side|off[\s-]?side|[no]/?s)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Direction();
    [GeneratedRegex(@"\b(?:aim\w*|beam|kick\w*|pull\w*|drift\w*|veer\w*)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Movement();
    [GeneratedRegex(@"\b(?:springs?|struts?)\b", RegexOptions.CultureInvariant)]
    private static partial Regex SpringOrStrut();
    [GeneratedRegex(@"\bfront\b|\b[no][./]?s[./]?f\b", RegexOptions.CultureInvariant)]
    private static partial Regex FrontWords();

    [GeneratedRegex(@"\brear\b|\b[no][./]?s[./]?r\b", RegexOptions.CultureInvariant)]
    private static partial Regex RearWords();

    [GeneratedRegex(@"\bnear[\s-]?side\b|\bn/side\b|\bn[./]?s(?:[./]?[fr])?\b|(?<!mm\s|%\s)\bleft[\s-]?(?:hand(?![\s-]?drive)|side|front|rear|sill|mirror|door|wheel|tyre|brake|headlamp|headlight|lamp|indicator)|\b(?:front|rear)[\s-]left\b", RegexOptions.CultureInvariant)]
    private static partial Regex NearsideWords();

    [GeneratedRegex(@"\boff[\s-]?side\b|\bo/side\b|\bo[./]?s(?:[./]?[fr])?\b|\bright[\s-]?(?:hand(?![\s-]?drive)|side|front|rear|sill|mirror|door|wheel|tyre|brake|headlamp|headlight|lamp|indicator)|\b(?:front|rear)[\s-]right\b", RegexOptions.CultureInvariant)]
    private static partial Regex OffsideWords();

    [GeneratedRegex(@"\b(?:pedals?|efficiency|monitoring|tpms|mil|malfunction indicator|system malfunction|anti-?lock|warning (?:lamp|light)|tell-?tale|steering (?:wheel|column)|spare|seat ?belts?|servo|master cylinder|(?:parking |hand ?)brake lever|vehicle structure|electrical wiring|(?:brake|clutch|steering) fluid (?:below|level|low|reservoir|contaminated|warning))\b|(?<!\bspring\b.{0,20})\bseats?\b", RegexOptions.CultureInvariant)]
    private static partial Regex NoOnePlace();

    [GeneratedRegex(@"\bengine\b.*\b(?:malfunction|mil|management)\b|\b(?:malfunction|mil)\b.*\bengine\b", RegexOptions.CultureInvariant)]
    private static partial Regex EngineLamp();

    [GeneratedRegex(@"\bhead ?(?:lamp|light)|\bdipped beam|\bmain beam", RegexOptions.CultureInvariant)]
    private static partial Regex Headlamp();

    [GeneratedRegex(@"\b(?:stop|brake|tail|rear|revers(?:e|ing)|(?:number|registration) plate) ?(?:lamp|light)|\breflectors?\b", RegexOptions.CultureInvariant)]
    private static partial Regex RearLamp();

    [GeneratedRegex(@"\b(?:position|fog|side|daytime running) ?(?:lamp|light)|(?<!\bwear )\bindicators?\b", RegexOptions.CultureInvariant)]
    private static partial Regex OtherLamp();

    [GeneratedRegex(@"\b(?:windscreen|wipers?|washers?)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Glass();

    [GeneratedRegex(@"brake|\b(?:dis[ck]|pad)s?\b|\bcall?ipers?\b", RegexOptions.CultureInvariant)]
    private static partial Regex Brake();

    [GeneratedRegex(@"\b(?:suspension|wishbones?|shock absorbers?|dampers?|anti-?roll|drop links?|ball joints?|steering|track ?rods?|drive ?shafts?|constant velocity|cv|(?:lower|upper|control|trailing) arms?)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Suspension();

    [GeneratedRegex(@"\b(?:tailgate|boot ?lid|bonnet|gas|clutch|door|catch|throttle)\b|\bboot (?:gas )?(?:strut|spring)", RegexOptions.CultureInvariant)]
    private static partial Regex OtherSpring();

    [GeneratedRegex(@"\b(?:sub-?frames?|chassis|underbody|floor|jacking)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Underbody();

    [GeneratedRegex(@"\b(?:exhausts?|dpf|emissions?|catalytic|lambda)\b", RegexOptions.CultureInvariant)]
    private static partial Regex ExhaustWords();

    [GeneratedRegex(@"\b(?:oil leak\w*|engine|coolant|battery)\b", RegexOptions.CultureInvariant)]
    private static partial Regex Engine();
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
