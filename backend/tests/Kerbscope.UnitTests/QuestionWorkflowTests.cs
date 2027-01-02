using System.Diagnostics;
using Kerbscope.Agents.Harness;
using Kerbscope.Agents.Orchestrators;
using Kerbscope.Agents.SpecialistAgents;
using Microsoft.Extensions.AI;

namespace Kerbscope.UnitTests;

/// <summary>
/// What the framework's workflow must not change on the way from a question to its answer (#672). Left alone, it ends
/// quietly when the person leaves, puts our errors inside its own, and hides the trace of the request from our steps.
/// </summary>
public class QuestionWorkflowTests
{
    private static readonly AgentRunRequest Pressed = new("Is this car safe?", Topic: HelpTopic.History);

    /// <summary>The kinds of error that the API treats in their own way, and one that it does not know.</summary>
    public static TheoryData<Exception> Errors => new()
    {
        new InvalidOperationException("ours"),
        new HttpRequestException("ours"),
        new TimeoutException("ours"),
        new IOException("ours"),
        // Without the person leaving: a time limit of our own, for example.
        new OperationCanceledException("ours"),
        new TaskCanceledException("ours")
    };

    [Theory]
    [MemberData(nameof(Errors), DisableDiscoveryEnumeration = true)]
    public async Task AnErrorInTheSpecialist_ComesBackAsItself(Exception error)
    {
        var orchestrator = Orchestrator(new Specialist((_, _) => throw error));

        var thrown = await Assert.ThrowsAnyAsync<Exception>(() => orchestrator.RunAsync(Pressed));

        Assert.Same(error, thrown);
        // The log of an unexpected error says where it happened.
        Assert.Contains(nameof(Specialist), thrown.StackTrace, StringComparison.Ordinal);
    }

    [Theory]
    [MemberData(nameof(Errors), DisableDiscoveryEnumeration = true)]
    public async Task AnErrorWhileAnEventIsSent_ComesBackAsItself(Exception error)
    {
        var orchestrator = Orchestrator(new Specialist(async (onEvent, token) => await onEvent!(Event, token)));

        var thrown = await Assert.ThrowsAnyAsync<Exception>(() => orchestrator.RunAsync(Pressed, (_, _) => throw error));

        Assert.Same(error, thrown);
    }

    [Fact]
    public async Task APersonWhoLeaves_EndsTheSpecialist()
    {
        using var left = new CancellationTokenSource();
        var ended = false;
        var orchestrator = Orchestrator(new Specialist(async (_, token) =>
        {
            await left.CancelAsync();
            ended = token == left.Token;
            await Task.Delay(Timeout.Infinite, token);
        }));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => orchestrator.RunAsync(Pressed, cancellationToken: left.Token).WaitAsync(TimeSpan.FromSeconds(10)));

        Assert.True(ended);
    }

    [Fact]
    public async Task APersonWhoLeavesWhileTheAiChooses_StartsNoSpecialist()
    {
        using var left = new CancellationTokenSource();
        var ran = false;
        var orchestrator = Orchestrator(new Specialist((_, _) => { ran = true; return Task.CompletedTask; }), new LeavesWhileChoosing(left));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => orchestrator.RunAsync(new AgentRunRequest("Is this car safe?"), cancellationToken: left.Token).WaitAsync(TimeSpan.FromSeconds(10)));

        Assert.False(ran);
    }

    [Fact]
    public async Task APersonWhoHasLeftAlready_StartsNothing()
    {
        var ran = false;
        var orchestrator = Orchestrator(new Specialist((_, _) => { ran = true; return Task.CompletedTask; }));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => orchestrator.RunAsync(Pressed, cancellationToken: new CancellationToken(canceled: true)));

        Assert.False(ran);
    }

    /// <summary>The services of a request, such as the database, are gone once the call ends. So no step may still be working then.</summary>
    [Fact]
    public async Task NoStepIsStillWorking_WhenThePersonHasLeft()
    {
        using var left = new CancellationTokenSource();
        var tidiedUp = false;
        var orchestrator = Orchestrator(new Specialist(async (_, _) =>
        {
            await left.CancelAsync();
            // Such as writing down what a call cost, which a person who leaves does not stop.
            await Task.Delay(100, CancellationToken.None);
            tidiedUp = true;
        }));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => orchestrator.RunAsync(Pressed, cancellationToken: left.Token));

        Assert.True(tidiedUp);
    }

    /// <summary>The calls to the database and to DVSA hang on the trace of the request that caused them.</summary>
    [Fact]
    public async Task OurStepsKeepTheTraceOfTheRequest()
    {
        using var request = new Activity("request").Start();
        Activity? seen = null;
        var orchestrator = Orchestrator(new Specialist((_, _) => { seen = Activity.Current; return Task.CompletedTask; }));

        await orchestrator.RunAsync(Pressed);

        Assert.Same(request, seen);
        Assert.Same(request, Activity.Current);
    }

    /// <summary>The page shows each event while the answer is being made, not all of them at the end.</summary>
    [Fact]
    public async Task AnEventArrivesBeforeTheAnswerIsReady()
    {
        var finish = new TaskCompletionSource();
        var arrived = new TaskCompletionSource();
        var orchestrator = Orchestrator(new Specialist(async (onEvent, token) =>
        {
            await onEvent!(Event, token);
            await finish.Task;
        }));

        var answer = orchestrator.RunAsync(Pressed, (_, _) => { arrived.SetResult(); return ValueTask.CompletedTask; });
        await arrived.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.False(answer.IsCompleted);
        finish.SetResult();

        Assert.Equal("done", (await answer).Summary);
    }

    [Fact]
    public async Task ManyQuestionsAtOnce_EachGetTheirOwnAnswer()
    {
        var orchestrator = Orchestrator(new Specialist((_, token) => Task.Delay(5, token)) { AnswersWithTheQuestion = true });

        var answers = await Task.WhenAll(Enumerable.Range(0, 50).Select(number =>
            orchestrator.RunAsync(Pressed with { Message = $"Question {number}" })));

        Assert.Equal(Enumerable.Range(0, 50).Select(number => $"Question {number}"), answers.Select(answer => answer.Summary));
    }

    private static readonly AgentRunEvent Event = new(Guid.Empty, "test", "tool-start", DateTimeOffset.UnixEpoch, new Dictionary<string, object?>());

    private static KerbscopeMultiAgentOrchestrator Orchestrator(IKerbscopeAgentHarness harness, IChatClient? ai = null) =>
        new(new MultiAgentOptions(), new SpecialistChooser(new MultiAgentOptions(), new AgentHarnessOptions(), ai), harness);

    private sealed class Specialist(Func<Func<AgentRunEvent, CancellationToken, ValueTask>?, CancellationToken, Task> works) : IKerbscopeAgentHarness
    {
        public bool AnswersWithTheQuestion { get; init; }

        public async Task<AgentRunResult> RunAsync(
            AgentDefinition agent, AgentHandoff handoff, AgentRunRequest request,
            Func<AgentRunEvent, CancellationToken, ValueTask>? onEvent = null, CancellationToken cancellationToken = default)
        {
            await works(onEvent, cancellationToken);
            return new AgentRunResult(
                Guid.NewGuid(), handoff, AgentRunStatuses.Completed, AnswersWithTheQuestion ? request.Message : "done",
                [], [], [], RequiresHumanApproval: false, ApprovalNote: null, Events: [], VerificationPassed: true, VerificationReasonCode: "test");
        }
    }

    private sealed class LeavesWhileChoosing(CancellationTokenSource left) : IChatClient
    {
        public async Task<ChatResponse> GetResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null, CancellationToken cancellationToken = default)
        {
            await left.CancelAsync();
            await Task.Delay(Timeout.Infinite, cancellationToken);
            throw new InvalidOperationException("The person has left.");
        }

        public async IAsyncEnumerable<ChatResponseUpdate> GetStreamingResponseAsync(
            IEnumerable<ChatMessage> messages, ChatOptions? options = null,
            [System.Runtime.CompilerServices.EnumeratorCancellation] CancellationToken cancellationToken = default)
        {
            await GetResponseAsync(messages, options, cancellationToken);
            yield break;
        }

        public object? GetService(Type serviceType, object? serviceKey = null) => null;

        public void Dispose()
        {
        }
    }
}
