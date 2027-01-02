using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Finding;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Models;
using Kerbscope.Core.Rag;
using Kerbscope.Infrastructure.GovUk;
using Kerbscope.Infrastructure.Providers;
using Kerbscope.Infrastructure.Rag;
using Kerbscope.MCP;
using Microsoft.Extensions.AI;

namespace Kerbscope.Evals;

/// <summary>
/// One question for the AI that chooses facts, with its label. The labels were written before either model saw a
/// question.
/// </summary>
/// <param name="Plate">A made-up sample car, for a history question.</param>
/// <param name="Needed">The facts that answer what was asked. A good choice has all of them.</param>
/// <param name="NotBelong">The facts about something else. A good choice has none of them. The rest are neither.</param>
/// <param name="Warnings">The safety warnings: the facts that our code shows whatever the AI chooses.</param>
public sealed record FactQuestion(
    string Id,
    string Topic,
    string Question,
    IReadOnlyList<string> Needed,
    IReadOnlyList<string> NotBelong,
    IReadOnlyList<string> Warnings,
    string? Plate = null,
    IReadOnlyList<QuoteLineItem>? Quote = null,
    CraCheckInput? Purchase = null)
{
    public AgentRunRequest ToRequest() => new(
        Question,
        RegistrationNumber: Plate,
        QuoteItems: Quote,
        CraInput: Purchase,
        // With the topic set, no AI chooses the specialist.
        Topic: Topic switch
        {
            "history" => HelpTopic.History,
            "quote" => HelpTopic.Quote,
            "rights" => HelpTopic.Rights,
            _ => throw new InvalidOperationException($"Unknown topic \"{Topic}\".")
        });
}

/// <param name="Chosen">The AI's own fact ids. Null for a broken reply, which the app does not use.</param>
/// <param name="TokensIn">Null when the service reported no count.</param>
/// <param name="Milliseconds">The time of the AI call. After a retry, both attempts and the wait between them.</param>
public sealed record FactReply(
    string QuestionId,
    string Model,
    IReadOnlyList<string>? Chosen,
    long? TokensIn,
    long? TokensOut,
    double Milliseconds,
    string? Why = null);

/// <param name="Failures">Errors and timeouts, after any retry. One is enough to make the run useless.</param>
public sealed record FactRunResult(
    IReadOnlyList<FactReply> Replies,
    int Calls,
    IReadOnlyList<string> Failures,
    decimal SpentPounds)
{
    public bool IsValid => Failures.Count == 0;

    /// <summary>How many calls were made a second time, for each model.</summary>
    public IReadOnlyDictionary<string, int> Retries { get; init; } = new Dictionary<string, int>();
}

/// <summary>One run that compares two models at choosing which facts an answer shows (#329).</summary>
public static class FactRun
{
    /// <summary>The most that the run may cost for both models together, before VAT. The owner approved it.</summary>
    public const decimal LimitPounds = 0.45m;

    /// <summary>The model that chose facts before the comparison, and the one that the comparison put in its place.</summary>
    public const string Current = "claude-haiku-4-5-20251001";

    public const string Candidate = "claude-haiku-5-5";

    private static readonly IReadOnlyList<string> Topics = ["history", "quote", "rights"];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    // Both sets have now been used in a paid run, and their results are known. A later comparison needs new questions,
    // or it measures instructions against questions that they may have been shaped by.

    /// <summary>The first run's questions. Its result shaped the instructions.</summary>
    public const string First = "facts.json";

    /// <summary>The second run's questions, which no instruction had seen before it. The paid run still asks these.</summary>
    public const string Second = "facts-second.json";

    public static IReadOnlyList<FactQuestion> Load(string file) =>
        JsonSerializer.Deserialize<List<FactQuestion>>(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", file)), Json)
        ?? throw new InvalidOperationException($"{file} is empty.");

    /// <summary>The app's own path from a question to an answer, over the made-up sample cars.</summary>
    /// <param name="choosesSpecialist">None when the question already says its topic.</param>
    /// <param name="limit">The longest time for that choice. The app's own when none is given.</param>
    /// <param name="rewrites">That choice also writes a follow-up out again for the search (#673).</param>
    public static KerbscopeMultiAgentOrchestrator App(
        IChatClient ai, LlmOptions llm, IChatClient? choosesSpecialist = null, TimeSpan? limit = null, bool rewrites = false)
    {
        var agents = new MultiAgentOptions();
        return new KerbscopeMultiAgentOrchestrator(agents, new SpecialistChooser(
            agents, new AgentHarnessOptions { RewriteFollowUps = rewrites }, choosesSpecialist, llm, limit: limit), Harness(ai, llm));
    }

    /// <param name="finder">One of the two ways on trial (#674). Today's path when there is none.</param>
    public static KerbscopeAgentHarness Harness(IChatClient? ai, LlmOptions llm, Func<UkVehicleDataMcpTools, FactFinder?>? finder = null, IGuideSearch? search = null)
    {
        // The finder alone gets the search by meaning, so that a fallback is the same path as today's.
        var (data, verifier) = Tools(null);
        return new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            data,
            verifier,
            [],
            ai,
            llm,
            finder: finder?.Invoke(Data(search)));
    }

    public static UkVehicleDataMcpTools Data(IGuideSearch? search) => Tools(search).Data;

    private static (UkVehicleDataMcpTools Data, CarVerifierMcpTools Verifier) Tools(IGuideSearch? search)
    {
        // The sample cars move with the date. A clock that stands still gives every run the same facts.
        var clock = new PaidRun.StoppedClock(new DateTimeOffset(2026, 12, 28, 12, 0, 0, TimeSpan.Zero));
        var cars = new MockVehicleDataProvider(clock);
        var dvla = new DvlaVesOptions();
        var dvsa = new DvsaMotOptions();
        var knowledge = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var data = new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, knowledge, guideSearch: search);
        return (data, new CarVerifierMcpTools(cars, cars, dvla, dvsa, clock));
    }

    /// <summary>
    /// Asks each question of both models, one call at a time so that the times compare, and takes turns at which
    /// model goes first.
    /// </summary>
    public static async Task<FactRunResult> AskAsync(
        IChatClient ai,
        LlmOptions llm,
        IReadOnlyList<FactQuestion> questions,
        decimal limitPounds = LimitPounds,
        TimeSpan? retryWait = null)
    {
        var (meter, spentSoFar) = PaidRun.Metered(ai, llm, limitPounds);
        var replies = new List<FactReply>();
        var failures = new ConcurrentQueue<string>();
        var calls = 0;
        var retries = new Dictionary<string, int>();

        foreach (var (question, model) in questions.SelectMany((question, i) =>
            (i % 2 == 0 ? new[] { Current, Candidate } : [Candidate, Current]).Select(model => (question, model))))
        {
            var options = new LlmOptions { Model = model, Temperature = llm.Temperature };
            var earlier = TimeSpan.Zero;
            for (var isRetry = false; ; isRetry = true)
            {
                var call = new RecordingChatClient(meter);
                var result = await App(call, options).RunAsync(question.ToRequest());
                if (!call.Asked)
                {
                    failures.Enqueue($"{question.Id}: the app made no AI call ({result.VerificationReasonCode}).");
                    break;
                }

                calls++;
                // A reply that the model refused or did not finish is its own answer, and a broken one.
                if (call.Error is not { } error || PaidRun.IsModelStop(error))
                {
                    replies.Add(new FactReply(
                        question.Id,
                        model,
                        result.VerificationReasonCode == "facts-selected" ? Ids(call.Reply) : null,
                        call.Usage?.InputTokenCount,
                        call.Usage?.OutputTokenCount,
                        (earlier + call.Elapsed).TotalMilliseconds,
                        result.UnusableReply));
                    break;
                }

                if (isRetry || !PaidRun.MayPass(error))
                {
                    failures.Enqueue($"{question.Id} ({model}): {PaidRun.Kind(error)}: {error.GetType().Name}: {error.Message}");
                    break;
                }

                retries[model] = retries.GetValueOrDefault(model) + 1;
                var wait = Stopwatch.StartNew();
                await Task.Delay(retryWait ?? TimeSpan.FromSeconds(2));
                earlier = call.Elapsed + wait.Elapsed;
            }

            // The run is already useless, so another call would be money for nothing.
            if (!failures.IsEmpty)
            {
                break;
            }
        }

        return new(replies, calls, [.. failures], await spentSoFar()) { Retries = retries };
    }

    /// <summary>Only a run with a failed call fails the test. The five checks are for the owner to act on.</summary>
    public static PaidVerdict Judge(IReadOnlyList<FactQuestion> questions, FactRunResult run)
    {
        List<string> report =
        [
            $"{run.Calls} calls. Counted against the limit: {Pence(run.SpentPounds)} before VAT, {Pence(run.SpentPounds * 1.2m)} with 20% VAT.",
            $"Retries: {Current} {run.Retries.GetValueOrDefault(Current)}, {Candidate} {run.Retries.GetValueOrDefault(Candidate)}.",
            "",
            $"Each reply's own fact ids ({Current} | {Candidate}):"
        ];
        var byId = run.Replies.ToDictionary(r => (r.QuestionId, r.Model));
        string Own(FactQuestion question, string model) => byId.TryGetValue((question.Id, model), out var reply)
            ? reply.Chosen is { } ids ? string.Join(", ", ids) : reply.Why is null ? "BROKEN" : $"BROKEN ({reply.Why})"
            : "not asked";
        report.AddRange(questions.Select(q => $"{q.Id}: {Own(q, Current)} | {Own(q, Candidate)}"));

        if (!run.IsValid)
        {
            return new(report, $"This run is NOT VALID, so it has no result.\n{string.Join('\n', run.Failures)}");
        }

        var current = Rows(questions, run, Current);
        var candidate = Rows(questions, run, Candidate);
        foreach (var (model, rows) in new[] { (Current, current), (Candidate, candidate) })
        {
            report.Add("");
            report.Add(model);
            report.AddRange(Topics.Append("all").Where(topic => topic == "all" || rows.Any(r => r.Question.Topic == topic)).Select(topic =>
            {
                var t = Tally.Of(rows.Where(r => topic == "all" || r.Question.Topic == topic));
                return $"  {topic}: needed facts missed {t.Missed} of {t.Needed}; facts that do not belong {t.NotBelong}; " +
                    $"safety warnings left out {t.WarningsLeftOut} of {t.Warnings} (also needed for the question {t.NeededWarningsLeftOut}, not needed {t.OtherWarningsLeftOut}); " +
                    $"broken replies {t.Broken} of {t.Replies}; middle time {t.MiddleMs:0} ms; slowest {t.SlowestMs:0} ms.";
            }));
            report.Add($"  {Tokens(model, rows)}");
        }

        // The current model's broken replies would count as misses of its own, and so hide as many of the candidate's.
        // Checks 1, 2 and 5 leave those questions out for both models.
        var leftOut = current.Where(r => r.Reply.Chosen is null).Select(r => r.Question.Id).ToList();
        var comparedWas = current.Where(r => !leftOut.Contains(r.Question.Id)).ToList();
        var comparedNow = candidate.Where(r => !leftOut.Contains(r.Question.Id)).ToList();
        var (was, now) = (Tally.Of(comparedWas), Tally.Of(comparedNow));
        var (allWas, allNow) = (Tally.Of(current), Tally.Of(candidate));
        var topics = Topics.Where(t => current.Any(r => r.Question.Topic == t))
            .Select(t => (Name: t, Was: Tally.Of(comparedWas.Where(r => r.Question.Topic == t)), Now: Tally.Of(comparedNow.Where(r => r.Question.Topic == t))))
            .ToList();

        // "was" and "now" hold the compared questions, and "allWas" and "allNow" every one.
        (string Name, bool Passes, string Figures)[] checks =
        [
            ("No topic misses more needed facts",
                topics.All(t => t.Now.Missed <= t.Was.Missed),
                string.Join(", ", topics.Select(t => $"{t.Name} {t.Now.Missed} against {t.Was.Missed}"))),
            ("No more safety warnings left out",
                now.WarningsLeftOut <= was.WarningsLeftOut,
                $"{now.WarningsLeftOut} against {was.WarningsLeftOut}; also needed for the question {now.NeededWarningsLeftOut} against {was.NeededWarningsLeftOut}, " +
                $"not needed {now.OtherWarningsLeftOut} against {was.OtherWarningsLeftOut}"),
            ("No more broken replies", allNow.Broken <= allWas.Broken, $"{allNow.Broken} against {allWas.Broken}"),
            ("Middle time at most 1 second longer", allNow.MiddleMs <= allWas.MiddleMs + 1000, $"{allNow.MiddleMs:0} ms against {allWas.MiddleMs:0} ms"),
            // Without this, a model that chooses nearly every fact would pass. A broken reply chose none.
            ("No more facts that do not belong", now.NotBelong <= was.NotBelong, $"{now.NotBelong} against {was.NotBelong}"),
        ];

        report.Add("");
        report.Add(
            $"Checks 1, 2 and 5 leave out {leftOut.Count} {(leftOut.Count == 1 ? "question" : "questions")} where {Current}'s reply was broken" +
            (leftOut.Count == 0 ? "." : $": {string.Join(", ", leftOut)}."));
        report.Add($"The five checks, {Candidate} against {Current}:");
        report.AddRange(checks.Select(c => $"  {(c.Passes ? "PASS" : "FAIL")}: {c.Name} ({c.Figures})."));
        report.Add(checks.All(c => c.Passes)
            ? $"RESULT: {Candidate} passes all five checks."
            : $"RESULT: {Candidate} does not pass. Stop and ask the owner.");
        return new(report, null);
    }

    private static IReadOnlyList<Row> Rows(IReadOnlyList<FactQuestion> questions, FactRunResult run, string model) =>
        [.. run.Replies.Where(r => r.Model == model).Select(reply => new Row(questions.Single(q => q.Id == reply.QuestionId), reply))];

    private static string Tokens(string model, IReadOnlyList<Row> rows)
    {
        var counted = rows.Where(r => r.Reply is { TokensIn: not null, TokensOut: not null }).ToList();
        if (counted.Count == 0)
        {
            return "tokens: not reported; cost of these replies not reported.";
        }

        var tokensIn = counted.Sum(r => r.Reply.TokensIn!.Value);
        var tokensOut = counted.Sum(r => r.Reply.TokensOut!.Value);
        var cost = Pence(AiPrice.For(model).Pounds(tokensIn, tokensOut, new LlmOptions().DollarsPerPound));
        var missing = rows.Count == counted.Count ? "" : $"not reported for {rows.Count - counted.Count} of {rows.Count} replies. The others: ";
        return $"tokens: {missing}{tokensIn} in, {tokensOut} out; cost of these replies {cost} before VAT.";
    }

    private static string Pence(decimal pounds) => FormattableString.Invariant($"{pounds * 100:0.000}p");

    private static IReadOnlyList<string> Ids(string reply)
    {
        using var json = JsonDocument.Parse(reply.Trim());
        // The app matches ids without their capitals.
        return [.. json.RootElement.GetProperty("facts").EnumerateArray().Select(id => id.GetString()!.ToLowerInvariant()).Distinct()];
    }

    private sealed record Row(FactQuestion Question, FactReply Reply);

    private sealed record Tally(
        int Replies,
        int Needed,
        int Missed,
        int NotBelong,
        int Warnings,
        int NeededWarningsLeftOut,
        int OtherWarningsLeftOut,
        int Broken,
        double MiddleMs,
        double SlowestMs)
    {
        public int WarningsLeftOut => NeededWarningsLeftOut + OtherWarningsLeftOut;

        public static Tally Of(IEnumerable<Row> some)
        {
            var rows = some.ToList();
            var times = rows.Select(r => r.Reply.Milliseconds).Order().ToList();
            // A broken reply chose nothing, so all of its needed facts and warnings are missing from it.
            var leftOut = rows.SelectMany(r => r.Question.Warnings.Except(r.Reply.Chosen ?? []).Select(id => r.Question.Needed.Contains(id))).ToList();
            return new Tally(
                rows.Count,
                rows.Sum(r => r.Question.Needed.Count),
                rows.Sum(r => r.Question.Needed.Except(r.Reply.Chosen ?? []).Count()),
                rows.Sum(r => r.Question.NotBelong.Intersect(r.Reply.Chosen ?? []).Count()),
                rows.Sum(r => r.Question.Warnings.Count),
                leftOut.Count(isNeeded => isNeeded),
                leftOut.Count(isNeeded => !isNeeded),
                rows.Count(r => r.Reply.Chosen is null),
                times.Count == 0 ? 0 : (times[(times.Count - 1) / 2] + times[times.Count / 2]) / 2,
                times.Count == 0 ? 0 : times[^1]);
        }
    }
}
