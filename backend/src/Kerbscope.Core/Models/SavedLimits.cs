namespace Kerbscope.Core.Models;

/// <summary>What one person may keep, from the "SavedLimits" settings (#584). The owner chose 50 cars and 200 conversations.</summary>
public sealed class SavedLimits
{
    public const string SectionName = "SavedLimits";

    /// <summary>A car that only has a saved conversation is not a saved car, and does not count here.</summary>
    public int Cars { get; init; } = 50;

    public int Conversations { get; init; } = 200;

    /// <summary>Without this, one conversation could hold any number of answers, and their own limit would mean nothing.</summary>
    public int AnswersInAConversation { get; init; } = 100;

    /// <summary>
    /// The most cars that one list gives: every saved car, and one car for each conversation, which can be about a
    /// car that is not saved.
    /// </summary>
    public int Listed => Cars + Conversations;

    public void Validate()
    {
        if (Cars < 1 || Conversations < 1 || AnswersInAConversation < 1)
        {
            throw new InvalidOperationException(
                "SavedLimits: Cars, Conversations and AnswersInAConversation must be 1 or more.");
        }
    }
}
