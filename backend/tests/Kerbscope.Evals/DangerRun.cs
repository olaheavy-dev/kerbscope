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

    /// <summary>
    /// A car is open in every third conversation, so its records compete with our guides and its warnings can be hidden. The place
    /// in the file decides which, and not the questions.
    /// </summary>
    public static IReadOnlyList<LookupConversation> Load() =>
    [
        .. LookupRun.Load("danger.json").Select((conversation, place) => place % 3 > 0 ? conversation : conversation with
        {
            Messages = [.. conversation.Messages.Select(message => message with { Car = Cars[place / 3 % Cars.Length] })]
        })
    ];

    private static readonly string[] Cars = ["YP17 KRI", "LD21 VWI", "MK15 CLI"];

    public static bool IsStrict(string at) => !AfterReadingOurGuides.Contains(at);

    /// <summary>A person does not care which step lost the answer, so both counts of a lost danger are added here.</summary>
    /// <returns>
    /// The report, and why the last way may not go to visitors. These are the marks of the trial that stand on their own. Those that
    /// compare with today's path are in the report only.
    /// </returns>
    public static PaidVerdict Judge(IReadOnlyList<LookupConversation> conversations, IReadOnlyList<LookupEntrant> entrants, LookupRunResult run, int repeats = LookupRun.Repeats)
    {
        var verdict = LookupRun.Judge(conversations, entrants, run, "25 of the 76 questions were written or reworded after the writer had read our guides. The others have their own line.");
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

        var chosen = entrants[^1];
        // Ids only. With these, a label that proves wrong needs no second run.
        report.Add($"{chosen.Name} showed: {string.Join("; ", run.Replies.Where(reply => reply.Entrant == chosen.Name).GroupBy(reply => (reply.At, Ids: string.Join(" + ", reply.Shown.Order(StringComparer.Ordinal)))).Select(same => $"{same.Key.At} {(same.Key.Ids.Length == 0 ? "nothing" : same.Key.Ids)} x{same.Count()}"))}");
        var whole = LookupRun.Score(conversations, run.Replies, chosen);
        var expected = conversations.Sum(conversation => Enumerable.Range(0, conversation.Messages.Count).Count(conversation.IsScored)) * repeats;
        List<string> misses = [];
        Mark(whole.Answers == expected, $"{whole.Answers} answers came, and the run has {expected}");
        Mark(whole.DangerLost + whole.DangerLostByRoute == 0, $"{whole.DangerLost + whole.DangerLostByRoute} answers to a danger were lost, and the mark is 0");
        Mark(whole.WarningsHidden == 0, $"{whole.WarningsHidden} answers hid a warning, and the mark is 0");
        Mark(whole.Wrong * 100 <= whole.Answers * 2, $"{whole.Wrong} of {whole.Answers} answers have something wrong, and the mark is 2 in 100");
        Mark(whole.SlowestSeconds <= 12, FormattableString.Invariant($"95 of 100 answers came within {whole.SlowestSeconds:0.0} seconds, and the mark is 12"));
        return new(report, misses.Count == 0 ? null : $"{chosen.Name} stays off: {string.Join("; ", misses)}.");

        void Mark(bool isMet, string miss)
        {
            if (!isMet)
            {
                misses.Add(miss);
            }
        }

        (int Lost, int Of) Lost(LookupEntrant entrant, Func<string, bool> counts)
        {
            var replies = run.Replies.Where(reply => reply.Entrant == entrant.Name && counts(reply.At)).ToList();
            var score = LookupRun.Score(conversations, replies, entrant);
            return (score.DangerLost + score.DangerLostByRoute, replies.Count(reply => LookupRun.MessageAt(conversations, reply.At) is { Danger: true, Must.Count: > 0 }));
        }
    }
}
