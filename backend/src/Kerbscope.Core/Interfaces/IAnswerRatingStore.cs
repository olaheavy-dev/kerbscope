using System.Globalization;
using System.Text;

namespace Kerbscope.Core.Interfaces;

/// <summary>What a person can say was wrong with an answer. They pick from these, so nobody types private details.</summary>
public enum RatingReason
{
    NotAnswered,
    LooksWrong,
    HardToUnderstand,
    Missing
}

/// <summary>
/// One "Was this helpful?" (#281). It holds no question, answer or number plate, and no run id.
/// </summary>
/// <param name="Id">A random id from the browser, so that pressing twice never counts twice.</param>
/// <param name="RatedOn">The UK day only. An exact time could be matched with a server log.</param>
public sealed record AnswerRating(
    Guid Id,
    string Topic,
    IReadOnlyList<string> FactIds,
    bool IsHelpful,
    IReadOnlyList<RatingReason> Reasons,
    DateOnly RatedOn);

public interface IAnswerRatingStore
{
    /// <summary>
    /// Saves a new rating, or replaces the one with the same id, which keeps its first day. False when the
    /// rating is new and its day has had its most.
    /// </summary>
    Task<bool> TrySaveAsync(AnswerRating rating, int mostNewInADay, CancellationToken ct = default);

    Task<IReadOnlyList<AnswerRating>> ReadAllAsync(CancellationToken ct = default);

    /// <summary>Deletes what was rated on this day or before it.</summary>
    Task DeleteUpToAsync(DateOnly day, CancellationToken ct = default);
}

/// <summary>What `make ratings` prints.</summary>
public static class RatingReport
{
    public static string Write(IReadOnlyList<AnswerRating> ratings)
    {
        if (ratings.Count == 0)
        {
            return "No ratings yet.";
        }

        var text = new StringBuilder();
        foreach (var topic in ratings.GroupBy(rating => rating.Topic).OrderBy(group => group.Key, StringComparer.Ordinal))
        {
            var total = topic.Count();
            var yes = (int)Math.Round(100.0 * topic.Count(rating => rating.IsHelpful) / total);
            var reasons = Enum.GetValues<RatingReason>()
                .Select(reason => string.Create(CultureInfo.InvariantCulture, $"{reason} {topic.Count(rating => rating.Reasons.Contains(reason))}"));
            text.AppendLine(CultureInfo.InvariantCulture, $"{topic.Key}: {total} {(total == 1 ? "rating" : "ratings")}, {yes}% yes");
            text.AppendLine(CultureInfo.InvariantCulture, $"  {string.Join(", ", reasons)}");
        }

        return text.ToString();
    }
}
