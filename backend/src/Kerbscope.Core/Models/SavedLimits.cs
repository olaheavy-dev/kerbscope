namespace Kerbscope.Core.Models;

/// <summary>What one person may keep, from the "SavedLimits" settings (#584). The owner chose 50 cars and 200 conversations.</summary>
public sealed class SavedLimits
{
    public const string SectionName = "SavedLimits";

    /// <summary>
    /// The highest that each setting can be. One list gives every saved car, so this also bounds that list for a
    /// person who saved cars under a higher setting than today's.
    /// </summary>
    public const int Highest = 1_000;

    /// <summary>A car that only has a saved conversation is not a saved car, and does not count here.</summary>
    public int Cars { get; init; } = 50;

    public int Conversations { get; init; } = 200;

    /// <summary>Without this, one conversation could hold any number of answers, and their own limit would mean nothing.</summary>
    public int AnswersInAConversation { get; init; } = 100;

    public void Validate()
    {
        if (Cars is < 1 or > Highest || Conversations is < 1 or > Highest || AnswersInAConversation is < 1 or > Highest)
        {
            throw new InvalidOperationException(
                $"SavedLimits: Cars, Conversations and AnswersInAConversation must be from 1 to {Highest}.");
        }
    }
}
