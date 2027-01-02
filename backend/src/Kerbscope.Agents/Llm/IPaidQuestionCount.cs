namespace Kerbscope.Agents.Llm;

/// <summary>
/// How many questions with the paid AI one visitor has left today (#62). One question can make several calls,
/// and counts once. Two of them can run at the same time, when a search was given up and still has to end (#671).
/// </summary>
public interface IPaidQuestionCount
{
    /// <summary>Once for each call. False when the visitor has had all of today's questions, so no paid call may be made.</summary>
    bool TryCount();

    /// <summary>
    /// After a <see cref="TryCount"/> that gave true, when that call was not made after all. The place goes back only when no
    /// other call of this question needs it.
    /// </summary>
    void Uncount();
}
