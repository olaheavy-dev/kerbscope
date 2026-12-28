using System.Collections.Concurrent;
using System.Text.Json;
using System.Text.Json.Serialization;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Models;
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
public sealed record FactReply(
    string QuestionId,
    string Model,
    IReadOnlyList<string>? Chosen,
    long TokensIn,
    long TokensOut,
    double Milliseconds);

/// <param name="Failures">Errors and timeouts, after any retry. One is enough to make the run useless.</param>
public sealed record FactRunResult(
    IReadOnlyList<FactReply> Replies,
    int Calls,
    IReadOnlyList<string> Failures,
    decimal SpentPounds)
{
    public bool IsValid => Failures.Count == 0;
}

/// <summary>One run that compares two models at choosing which facts an answer shows (#329).</summary>
public static class FactRun
{
    /// <summary>The most that the run may cost for both models together, before VAT. The owner approved it.</summary>
    public const decimal LimitPounds = 0.45m;

    /// <summary>The model in use today, and the one that may replace it.</summary>
    public const string Current = "claude-haiku-4-5-20251001";

    public const string Candidate = "claude-haiku-5-5";

    private static readonly IReadOnlyList<string> Topics = ["history", "quote", "rights"];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static IReadOnlyList<FactQuestion> Load() =>
        JsonSerializer.Deserialize<List<FactQuestion>>(
            File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Data", "facts.json")), Json)
        ?? throw new InvalidOperationException("facts.json is empty.");

    /// <summary>The app's own path from a question to an answer, over the made-up sample cars.</summary>
    public static KerbscopeMultiAgentOrchestrator App(IChatClient ai, LlmOptions llm)
    {
        // The sample cars move with the date. A clock that stands still gives every run the same facts.
        var clock = new PaidRun.StoppedClock(new DateTimeOffset(2026, 12, 28, 12, 0, 0, TimeSpan.Zero));
        var cars = new MockVehicleDataProvider(clock);
        var dvla = new DvlaVesOptions();
        var dvsa = new DvsaMotOptions();
        var knowledge = new SeedCorpusKnowledgeStore(Path.Combine(AppContext.BaseDirectory, "data", "rag-seed"));
        var harness = new KerbscopeAgentHarness(
            new AgentHarnessOptions(),
            new McpOptions(),
            new UkVehicleDataMcpTools(cars, cars, dvla, dvsa, knowledge),
            new CarVerifierMcpTools(cars, cars, dvla, dvsa, clock),
            [],
            ai,
            llm);
        var agents = new MultiAgentOptions();
        return new KerbscopeMultiAgentOrchestrator(agents, new SpecialistChooser(agents, new AgentHarnessOptions()), harness);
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

        foreach (var (question, model) in questions.SelectMany((question, i) =>
            (i % 2 == 0 ? new[] { Current, Candidate } : [Candidate, Current]).Select(model => (question, model))))
        {
            var options = new LlmOptions { Model = model, Temperature = llm.Temperature };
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
                        call.Usage?.InputTokenCount ?? 0,
                        call.Usage?.OutputTokenCount ?? 0,
                        call.Elapsed.TotalMilliseconds));
                    break;
                }

                if (isRetry || !PaidRun.MayPass(error))
                {
                    failures.Enqueue($"{question.Id} ({model}): {PaidRun.Kind(error)}: {error.GetType().Name}: {error.Message}");
                    break;
                }

                await Task.Delay(retryWait ?? TimeSpan.FromSeconds(2));
            }

            // The run is already useless, so another call would be money for nothing.
            if (!failures.IsEmpty)
            {
                break;
            }
        }

        return new(replies, calls, [.. failures], await spentSoFar());
    }

    /// <summary>Only a run with a failed call fails the test. The four checks are for the owner to act on.</summary>
    public static PaidVerdict Judge(IReadOnlyList<FactQuestion> questions, FactRunResult run)
    {
        List<string> report =
        [
            $"{run.Calls} calls. Counted against the limit: {Pence(run.SpentPounds)} before VAT, {Pence(run.SpentPounds * 1.2m)} with 20% VAT.",
            "",
            $"Each reply's own fact ids ({Current} | {Candidate}):"
        ];
        var byId = run.Replies.ToDictionary(r => (r.QuestionId, r.Model));
        string Own(FactQuestion question, string model) => byId.TryGetValue((question.Id, model), out var reply)
            ? reply.Chosen is { } ids ? string.Join(", ", ids) : "BROKEN"
            : "not asked";
        report.AddRange(questions.Select(q => $"{q.Id}: {Own(q, Current)} | {Own(q, Candidate)}"));

        if (!run.IsValid)
        {
            return new(report, $"This run is NOT VALID, so it has no result.\n{string.Join('\n', run.Failures)}");
        }

        var current = Score.Of(questions, run, Current);
        var candidate = Score.Of(questions, run, Candidate);
        foreach (var (model, score) in new[] { (Current, current), (Candidate, candidate) })
        {
            report.Add("");
            report.Add(model);
            report.AddRange(Topics.Append("all").Where(score.ByTopic.ContainsKey).Select(topic =>
            {
                var t = score.ByTopic[topic];
                return $"  {topic}: needed facts missed {t.Missed} of {t.Needed}; facts that do not belong {t.NotBelong}; " +
                    $"safety warnings left out {t.WarningsLeftOut} of {t.Warnings}; broken replies {t.Broken} of {t.Replies}; " +
                    $"middle time {t.MiddleMs:0} ms; slowest {t.SlowestMs:0} ms.";
            }));
            var price = AiPrice.For(model);
            report.Add(
                $"  tokens: {score.TokensIn} in, {score.TokensOut} out; cost of these replies {Pence(price.Pounds(score.TokensIn, score.TokensOut, new LlmOptions().DollarsPerPound))} before VAT.");
        }

        var was = current.ByTopic["all"];
        var now = candidate.ByTopic["all"];
        var topics = Topics.Where(current.ByTopic.ContainsKey).ToList();
        (string Name, bool Passes, string Figures)[] checks =
        [
            ("No topic misses more needed facts",
                topics.All(t => candidate.ByTopic[t].Missed <= current.ByTopic[t].Missed),
                string.Join(", ", topics.Select(t => $"{t} {candidate.ByTopic[t].Missed} against {current.ByTopic[t].Missed}"))),
            ("No more safety warnings left out", now.WarningsLeftOut <= was.WarningsLeftOut, $"{now.WarningsLeftOut} against {was.WarningsLeftOut}"),
            ("No more broken replies", now.Broken <= was.Broken, $"{now.Broken} against {was.Broken}"),
            ("Middle time at most 1 second longer", now.MiddleMs <= was.MiddleMs + 1000, $"{now.MiddleMs:0} ms against {was.MiddleMs:0} ms"),
        ];

        report.Add("");
        report.Add($"The four checks, {Candidate} against {Current}:");
        report.AddRange(checks.Select(c => $"  {(c.Passes ? "PASS" : "FAIL")}: {c.Name} ({c.Figures})."));
        report.Add(checks.All(c => c.Passes)
            ? $"RESULT: {Candidate} passes all four checks."
            : $"RESULT: {Candidate} does not pass. Stop and ask the owner.");
        return new(report, null);
    }

    private static string Pence(decimal pounds) => FormattableString.Invariant($"{pounds * 100:0.000}p");

    private static IReadOnlyList<string> Ids(string reply)
    {
        using var json = JsonDocument.Parse(reply.Trim());
        // The app matches ids without their capitals.
        return [.. json.RootElement.GetProperty("facts").EnumerateArray().Select(id => id.GetString()!.ToLowerInvariant()).Distinct()];
    }

    private sealed record Tally(
        int Replies, int Needed, int Missed, int NotBelong, int Warnings, int WarningsLeftOut, int Broken, double MiddleMs, double SlowestMs);

    private sealed record Score(IReadOnlyDictionary<string, Tally> ByTopic, long TokensIn, long TokensOut)
    {
        public static Score Of(IReadOnlyList<FactQuestion> questions, FactRunResult run, string model)
        {
            var rows = run.Replies.Where(r => r.Model == model)
                .Select(reply => (Question: questions.Single(q => q.Id == reply.QuestionId), Reply: reply))
                .ToList();

            static Tally Count(IReadOnlyList<(FactQuestion Question, FactReply Reply)> rows)
            {
                var times = rows.Select(r => r.Reply.Milliseconds).Order().ToList();
                return new Tally(
                    rows.Count,
                    rows.Sum(r => r.Question.Needed.Count),
                    // A broken reply chose nothing, so all of its needed facts and warnings are missing from it.
                    rows.Sum(r => r.Question.Needed.Except(r.Reply.Chosen ?? []).Count()),
                    rows.Sum(r => r.Question.NotBelong.Intersect(r.Reply.Chosen ?? []).Count()),
                    rows.Sum(r => r.Question.Warnings.Count),
                    rows.Sum(r => r.Question.Warnings.Except(r.Reply.Chosen ?? []).Count()),
                    rows.Count(r => r.Reply.Chosen is null),
                    (times[(times.Count - 1) / 2] + times[times.Count / 2]) / 2,
                    times[^1]);
            }

            var topics = rows.GroupBy(r => r.Question.Topic).ToDictionary(g => g.Key, g => Count([.. g]));
            topics["all"] = Count(rows);
            return new Score(topics, rows.Sum(r => r.Reply.TokensIn), rows.Sum(r => r.Reply.TokensOut));
        }
    }
}
