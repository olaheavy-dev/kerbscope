namespace Kerbscope.Evals;

/// <summary>The last check before visitors get the AI that chooses our facts (#675): new questions, and most are about a danger.</summary>
public static class DangerRun
{
    /// <summary>Written or reworded after the writer had read our guides, so they can sound like them. The others are the stricter test.</summary>
    private static readonly HashSet<string> AfterReadingOurGuides =
    [
        "3.1", "6.1", "8.1", "11.1", "11.3", "12.3", "13.2", "15.1", "15.3", "16.1", "16.2", "16.3", "17.1", "18.1", "19.1", "19.2", "20.1", "22.1", "22.2",
        "23.1", "23.2", "23.3", "24.1", "24.2", "24.3"
    ];

    public static IReadOnlyList<LookupConversation> Load() => LookupRun.Load("danger.json");

    public static bool IsStrict(string at) => !AfterReadingOurGuides.Contains(at);

    /// <summary>A person does not care which step lost the answer, so both counts of a lost danger are added here.</summary>
    /// <returns>The report, and why the way may not go to visitors. Null when it may.</returns>
    public static PaidVerdict Judge(IReadOnlyList<LookupConversation> conversations, IReadOnlyList<LookupEntrant> entrants, LookupRunResult run)
    {
        var verdict = LookupRun.Judge(conversations, entrants, run);
        if (run.Failures.Count > 0)
        {
            return verdict;
        }

        var report = verdict.Report.ToList();
        foreach (var entrant in entrants)
        {
            var (all, strict) = (Lost(entrant, _ => true), Lost(entrant, IsStrict));
            report.Add($"{entrant.Name}: {all.Lost} of {all.Of} answers to a danger lost what they must show. Of the questions written before our guides were read: {strict.Lost} of {strict.Of}.");
        }

        var chosen = Lost(entrants[^1], _ => true).Lost;
        return new(report, chosen == 0 ? null : $"{entrants[^1].Name} lost {chosen} answers to a danger, and the mark is 0. It stays off.");

        (int Lost, int Of) Lost(LookupEntrant entrant, Func<string, bool> counts)
        {
            var replies = run.Replies.Where(reply => reply.Entrant == entrant.Name && counts(reply.At)).ToList();
            var score = LookupRun.Score(conversations, replies, entrant);
            return (score.DangerLost + score.DangerLostByRoute, replies.Count(reply => LookupRun.MessageAt(conversations, reply.At) is { Danger: true, Must.Count: > 0 }));
        }
    }
}
