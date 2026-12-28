using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Llm;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Core.Verifiers;
using Kerbscope.Infrastructure.Persistence;
using Microsoft.Extensions.AI;
using Microsoft.Extensions.Logging.Abstractions;

namespace Kerbscope.Evals;

/// <param name="Failures">Calls that gave no answer of the model's own. One is enough to make the run useless.</param>
public sealed record PaidRunResult(
    IReadOnlyDictionary<string, string> Answers,
    int Calls,
    IReadOnlyList<string> Failures,
    decimal SpentPounds)
{
    public bool IsValid => Failures.Count == 0;
}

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
        int parallel = 5)
    {
        // The limit is for a UK day. A clock that stands still makes it a limit for this run, also over midnight.
        var clock = new StoppedClock(TimeProvider.System.GetUtcNow());
        var store = new InMemoryAiSpendStore();
        var options = new LlmOptions { DailyLimitPounds = limitPounds, DollarsPerPound = llm.DollarsPerPound };
        var limit = new AiDailyLimit(store, options, clock, NullLogger<AiDailyLimit>.Instance);
        var counter = new FailureCounter(new MeteredChatClient(ai, limit, llm, clock, NullLogger<MeteredChatClient>.Instance));
        var chooser = new SpecialistChooser(new MultiAgentOptions(), new AgentHarnessOptions(), counter, llm, limit: timeout);

        var answers = new ConcurrentDictionary<string, string>(StringComparer.Ordinal);
        await Parallel.ForEachAsync(questions, new ParallelOptions { MaxDegreeOfParallelism = parallel }, async (question, ct) =>
        {
            // The run is already useless, so another call would be money for nothing.
            if (!counter.Failures.IsEmpty)
            {
                return;
            }

            var choice = await chooser.ChooseAsync(new AgentRunRequest(question.Question), ct);
            answers[question.Question] = choice.Kind switch
            {
                RoutingChoiceKind.OffTopic => SpecialistChooser.OffTopicId,
                RoutingChoiceKind.Greeting => SpecialistChooser.GreetingId,
                _ => choice.Decision?.SelectedAgent.Id ?? AskedThePerson
            };
        });

        var spent = await store.ReadAsync(JevVerifiers.GetUkToday(clock), CancellationToken.None);
        return new(answers, counter.Calls, [.. counter.Failures], spent.Spent);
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
    /// The chooser hides every error, because a person must never see one. A run that hid one would score it as a
    /// wrong answer, so this notes it first.
    /// </summary>
    private sealed class FailureCounter(IChatClient inner) : DelegatingChatClient(inner)
    {
        private int _calls;

        public int Calls => _calls;

        public ConcurrentQueue<string> Failures { get; } = new();

        public override async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages,
            ChatOptions? options = null,
            [EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref _calls);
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
                    var kind = error switch
                    {
                        AiLimitReachedException => "spending limit",
                        OperationCanceledException or TimeoutException => "timeout",
                        _ => "error from the service"
                    };
                    Failures.Enqueue($"{kind}: {error.GetType().Name}: {error.Message}");
                    throw;
                }

                yield return updates.Current;
            }
        }
    }
}
