using System.Collections.Concurrent;
using System.Net;
using System.Runtime.CompilerServices;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.Evals;

/// <param name="Failures">Calls that gave no answer of the model's own, even after a second try. One is enough to make the run useless.</param>
public sealed record PaidRunResult(
    IReadOnlyDictionary<string, string> Answers,
    int Calls,
    IReadOnlyList<string> Failures,
    decimal SpentPounds)
{
    public bool IsValid => Failures.Count == 0;
}

/// <param name="Report">What to print, whether or not the run counts.</param>
/// <param name="Failure">Why the test fails, or null.</param>
public sealed record PaidVerdict(IReadOnlyList<string> Report, string? Failure);

/// <summary>One run of the AI that chooses a specialist, with its own spending limit (#288).</summary>
public static class PaidRun
{
    /// <summary>The most that one run may cost, before VAT. The owner approved up to three such runs.</summary>
    public const decimal LimitPounds = 0.15m;

    public const string AskedThePerson = "asked the person";

    private const string Unseen = "routing-unseen.json";
    private const string Routing = "routing.json";
    private const string Scope = "routing-scope.json";

    /// <param name="sets">"tuning" for the sets that may shape the instructions, or "all".</param>
    public static IReadOnlyList<string> Files(string? sets) => sets switch
    {
        null or "" or "all" => [Unseen, Routing, Scope],
        "tuning" => [Routing, Scope],
        _ => throw new ArgumentException($"Unknown sets \"{sets}\". Use \"tuning\" or \"all\".", nameof(sets))
    };

    public static async Task<PaidRunResult> AskAsync(
        IChatClient ai,
        LlmOptions llm,
        IReadOnlyList<EvalQuestion> questions,
        decimal limitPounds = LimitPounds,
        TimeSpan? timeout = null,
        int parallel = 5,
        TimeSpan? retryWait = null)
    {
        // The limit is for a UK day. A clock that stands still makes it a limit for this run, also over midnight.
        var clock = new StoppedClock(TimeProvider.System.GetUtcNow());
        var store = new InMemoryAiSpendStore();
        var options = new LlmOptions { DailyLimitPounds = limitPounds, DollarsPerPound = llm.DollarsPerPound };
        var limit = new AiDailyLimit(store, options, clock, NullLogger<AiDailyLimit>.Instance);
        var meter = new MeteredChatClient(ai, limit, llm, clock, NullLogger<MeteredChatClient>.Instance);
        var failures = new ConcurrentQueue<string>();
        var calls = 0;

        var answers = new ConcurrentDictionary<string, string>(StringComparer.Ordinal);
        await Parallel.ForEachAsync(questions, new ParallelOptions { MaxDegreeOfParallelism = parallel }, async (question, ct) =>
        {
            // The run is already useless, so another call would be money for nothing.
            if (!failures.IsEmpty)
            {
                return;
            }

            for (var isRetry = false; ; isRetry = true)
            {
                var call = new CallNote(meter);
                var chooser = new SpecialistChooser(new MultiAgentOptions(), new AgentHarnessOptions(), call, llm, limit: timeout);
                Interlocked.Increment(ref calls);
                var choice = await chooser.ChooseAsync(new AgentRunRequest(question.Question), ct);

                // A reply that the model refused or did not finish is its own answer, and a wrong one.
                if (call.Error is not { } error || IsModelStop(error))
                {
                    answers[question.Question] = choice.Kind switch
                    {
                        RoutingChoiceKind.OffTopic => SpecialistChooser.OffTopicId,
                        RoutingChoiceKind.Greeting => SpecialistChooser.GreetingId,
                        _ => choice.Decision?.SelectedAgent.Id ?? AskedThePerson
                    };
                    return;
                }

                if (isRetry || !MayPass(error))
                {
                    failures.Enqueue($"{question.Id}: {Kind(error)}: {error.GetType().Name}: {error.Message}");
                    return;
                }

                await Task.Delay(retryWait ?? TimeSpan.FromSeconds(2), ct);
            }
        });

        var spent = await store.ReadAsync(JevVerifiers.GetUkToday(clock), CancellationToken.None);
        return new(answers, calls, [.. failures], spent.Spent);
    }

    /// <summary>
    /// A run with a failed call has no score, so it shows the answers that were paid for. The pass marks fail only a
    /// run of all the sets: a tuning run reports them.
    /// </summary>
    public static PaidVerdict Judge(IReadOnlyDictionary<string, IReadOnlyList<EvalQuestion>> files, PaidRunResult run)
    {
        List<string> report = [$"{run.Calls} calls, £{run.SpentPounds:0.0000} before VAT."];
        if (!run.IsValid)
        {
            report.AddRange(
                from question in files.Values.SelectMany(questions => questions)
                where run.Answers.ContainsKey(question.Question)
                select $"{question.Id}: \"{question.Question}\" got {run.Answers[question.Question]}, expected {question.Expected}.");
            return new(report, $"This run is NOT VALID, so it has no score.\n{string.Join('\n', run.Failures)}");
        }

        var misses = Misses(files, run.Answers);
        report.AddRange(misses.Count == 0 ? ["Every pass mark in these sets is met."] : misses);
        var isFullRun = Files("all").All(files.ContainsKey);
        return new(report, isFullRun && misses.Count > 0 ? string.Join('\n', misses) : null);
    }

    /// <summary>The pass marks that the run missed. Only the groups in the files are marked.</summary>
    public static IReadOnlyList<string> Misses(
        IReadOnlyDictionary<string, IReadOnlyList<EvalQuestion>> files,
        IReadOnlyDictionary<string, string> answers)
    {
        var misses = new List<string>();

        void Mark(string name, string file, int needed, Func<EvalQuestion, bool> inGroup, Func<EvalQuestion, string, bool> isRight)
        {
            if (!files.TryGetValue(file, out var questions))
            {
                return;
            }

            var group = questions.Where(inGroup).ToList();
            var right = group.Count(q => isRight(q, answers[q.Question]));
            if (right < needed)
            {
                misses.Add($"{name}: {right} of {group.Count}, and the mark is {needed}.");
            }
        }

        static bool IsExpected(EvalQuestion question, string answer) => answer == question.Expected;

        Mark("Unseen", Unseen, 98, _ => true, IsExpected);
        Mark("Routing", Routing, 60, _ => true, IsExpected);
        Mark("Off topic", Scope, 32, q => q.Expected == SpecialistChooser.OffTopicId, IsExpected);
        Mark("Greetings", Scope, 9, q => q.Expected == SpecialistChooser.GreetingId, IsExpected);
        Mark(
            "Car questions not refused",
            Scope,
            15,
            q => q.Id.StartsWith("car-", StringComparison.Ordinal),
            (_, answer) => answer is not (SpecialistChooser.OffTopicId or SpecialistChooser.GreetingId or AskedThePerson));
        return misses;
    }

    private sealed class StoppedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    /// <summary>
    /// The service answered, and the model stopped early. <see cref="AnthropicChatClient"/> says so only in its
    /// message, and a test pins those words.
    /// </summary>
    private static bool IsModelStop(Exception error) => error is InvalidOperationException &&
        (error.Message.Contains("stop_reason=refusal", StringComparison.Ordinal) ||
         error.Message.Contains("stop_reason=max_tokens", StringComparison.Ordinal));

    /// <summary>
    /// A timeout, "too many requests", a fault at the service, a busy service that says so part way through its reply,
    /// or a lost connection can be gone a moment later. The meter has already counted what the first attempt may have
    /// cost, so the run's limit holds for the second one too.
    /// </summary>
    private static bool MayPass(Exception error) => error switch
    {
        OperationCanceledException or TimeoutException or IOException => true,
        HttpRequestException { StatusCode: { } status } => status == HttpStatusCode.TooManyRequests || (int)status >= 500,
        // No status: no answer came at all.
        HttpRequestException => true,
        // <see cref="AnthropicChatClient"/> names the error only in its message, and a test pins those words.
        InvalidOperationException => error.Message.Contains("error event: overloaded_error", StringComparison.Ordinal),
        _ => false
    };

    private static string Kind(Exception error) => error switch
    {
        AiLimitReachedException => "spending limit",
        OperationCanceledException or TimeoutException => "timeout",
        _ => "error from the service"
    };

    /// <summary>
    /// The chooser hides every error, because a person must never see one. A run that hid one would score it as a
    /// wrong answer, so this notes it first. One for each call, and never disposed: the meter is shared.
    /// </summary>
    private sealed class CallNote(IChatClient inner) : DelegatingChatClient(inner)
    {
        public Exception? Error { get; private set; }

        public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await using var updates = base.GetStreamingResponseAsync(messages, options, cancellationToken)
                .GetAsyncEnumerator(cancellationToken);
            while (true)
            {
                try
                {
                    if (!await updates.MoveNextAsync())
                    {
                        break;
                    }
                }
                catch (Exception error)
                {
                    Error = error;
                    throw;
                }

                yield return updates.Current;
            }
        }
    }
}
