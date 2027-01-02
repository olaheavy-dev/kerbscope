using System.Diagnostics;
using System.Runtime.ExceptionServices;
using Kerbscope.Agents.Harness;
using Microsoft.Agents.AI.Workflows;

namespace Kerbscope.Agents.Orchestrators;

/// <summary>A question, and who should answer it.</summary>
public sealed record UnderstoodQuestion(AgentRunRequest Request, RoutingChoice Choice);

/// <summary>
/// The path of a question, as one workflow of Microsoft Agent Framework (decision 0011): Understand, and then one
/// specialist or a reply in our own words. Each later step of #653 is a step here.
/// </summary>
/// <remarks>
/// Nobody may add <c>WithOpenTelemetry</c> to this workflow: the framework then writes the words of our errors into traces,
/// and they can hold a question. <c>TheFrameworkWritesNoTraceAndNoLog</c> fails when anybody does. Read in the source of
/// version 1.29.0. <c>QuestionWorkflowTests</c> has what the framework changes, and what we undo.
/// </remarks>
public static class QuestionWorkflow
{
    public static async Task<AgentRunResult> RunAsync(
        AgentRunRequest request,
        Func<AgentRunRequest, CancellationToken, Task<RoutingChoice>> understandAsync,
        Func<UnderstoodQuestion, AgentRoutingDecision, CancellationToken, Task<AgentRunResult>> askSpecialistAsync,
        Func<RoutingChoiceKind, AgentRunResult> replyInOurOwnWords,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        // The framework sets no current trace for our steps, so each step gets the one of the request back.
        var trace = Activity.Current;
        ExceptionDispatchInfo? ours = null;

        var understand = Step<AgentRunRequest, UnderstoodQuestion>("Understand", async (asked, ct) =>
            new UnderstoodQuestion(asked, await understandAsync(asked, ct)));
        var specialist = Step<UnderstoodQuestion, AgentRunResult>("Specialist", (understood, ct) =>
            askSpecialistAsync(understood, understood.Choice.Decision!, ct));
        var ownWords = Step<UnderstoodQuestion, AgentRunResult>("OwnWords", (understood, _) =>
            Task.FromResult(replyInOurOwnWords(understood.Choice.Kind)));

        var workflow = new WorkflowBuilder(understand)
            .AddSwitch(understand, next => next
                .AddCase<UnderstoodQuestion>(understood => understood?.Choice.Decision is not null, specialist)
                .WithDefault(ownWords))
            .WithOutputFrom(specialist, ownWords)
            .Build();

        // Lockstep runs our steps in this call. The default runs them in the background, where a step could go on after
        // the person has left and the services of the request are gone.
        await using var run = await InProcessExecution.Lockstep.RunAsync(workflow, request, cancellationToken: cancellationToken);

        // The framework puts an error of ours inside one of its own, and ends quietly when the person has left.
        ours?.Throw();
        cancellationToken.ThrowIfCancellationRequested();

        foreach (var happened in run.OutgoingEvents)
        {
            switch (happened)
            {
                case WorkflowErrorEvent { Exception: { } error }:
                    throw new InvalidOperationException("The workflow of a question failed outside our own steps.", error);
                case WorkflowOutputEvent output when output.Is<AgentRunResult>(out var answer):
                    return answer;
            }
        }

        throw new InvalidOperationException("The workflow of a question ended without an answer.");

        ExecutorBinding Step<TIn, TOut>(string name, Func<TIn, CancellationToken, Task<TOut>> worksAsync)
        {
            Func<TIn, IWorkflowContext, CancellationToken, ValueTask<TOut>> step = async (message, _, _) =>
            {
                Activity.Current = trace;
                try
                {
                    // The caller's own token, not the framework's copy: it tells a person who left from a time limit of ours.
                    return await worksAsync(message, cancellationToken);
                }
                catch (Exception error)
                {
                    ours ??= ExceptionDispatchInfo.Capture(error);
                    throw;
                }
            };
            return step.BindAsExecutor(name);
        }
    }
}
