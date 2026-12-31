namespace Kerbscope.Core.Models;

/// <summary>
/// Our short answer about one car, as the rule that gave it. The words stay in one place, buyerAnswer.ts in the
/// frontend, so a saved car follows them when they change.
/// </summary>
/// <param name="Code">One of <see cref="Codes"/>.</param>
/// <param name="Count">How many items the last MOT listed. Only <see cref="Items"/> has it.</param>
public sealed record ShortAnswer(string Code, int? Count = null)
{
    /// <summary>No rule found anything. The page has no rule for it (<c>rule: null</c>), so it has a word here.</summary>
    public const string Clear = "clear";

    /// <summary>The one answer with a number in its words.</summary>
    public const string Items = "items";

    /// <summary>Far more than one MOT lists. It only keeps out a number that makes no sense.</summary>
    public const int MostItems = 999;

    /// <summary>The same as RULES in frontend/src/lib/vehicles/buyerAnswer.ts, and "clear". A test compares them.</summary>
    public static readonly IReadOnlyList<string> Codes =
    [
        "mileage", "faults", "recall", "mot", "unread", "incomplete", "failed", Items, "export", "record", "costs",
        "unknown", Clear
    ];

    public bool IsKnown() => Codes.Contains(Code) && (Code == Items ? Count is >= 1 and <= MostItems : Count is null);
}
