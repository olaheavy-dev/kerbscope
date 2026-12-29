namespace Kerbscope.Agents.Llm;

/// <summary>
/// How many questions with the paid AI one visitor has left today (#62). One question can make several calls,
/// and counts once.
/// </summary>
public interface IPaidQuestionCount
{
    /// <summary>True once this question has its place.</summary>
    bool IsCounted { get; }

    /// <summary>False when the visitor has had all of today's questions, so no paid call may be made.</summary>
    bool TryCount();

    /// <summary>Gives the place back, when no call was made after all.</summary>
    void Uncount();
}
