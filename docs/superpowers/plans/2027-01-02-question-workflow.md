# The path of a question as one workflow (#672)

Step 7a of [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). [Decision 0011](../../decisions/0011-full-rag-on-agent-framework.md) chose it. A person sees no change.

## What a workflow is

A workflow is a set of steps joined by arrows. Each step is a piece of our code, and the framework carries the result of one step to the next. See [Microsoft's page](https://learn.microsoft.com/agent-framework/workflows/).

```
question -> Understand -> Specialist   when somebody should answer
                       -> OwnWords     a greeting, a question about something else, or "What do you need help with?"
```

`QuestionWorkflow` has the arrows, and `KerbscopeMultiAgentOrchestrator` says what each step does. Later steps of #653, such as Retrieve and Judge, become more steps here.

## What the framework changes, and what we undo

Read in the [source of version 1.29.0](https://github.com/microsoft/agent-framework/tree/dotnet-1.29.0/dotnet/src/Microsoft.Agents.AI.Workflows). Each line has a test that fails without our code, in `QuestionWorkflowTests` or `FactAnswerHarnessTests`.

| The framework | What would go wrong | What we do |
| --- | --- | --- |
| Puts an error of ours inside its own (`TargetInvocationException`) and returns as if all were well | The page and our log would get another error, or none | Keep the first error and throw it again, with the place where it happened |
| Ends quietly when the person leaves | We would see "no answer" and call it a fault | Throw, as our steps do |
| Gives each step its own copy of the signal that the person has left | The record of costs compares that signal, so it would depend on how the framework links its copy | Give each step the caller's own signal |
| Sets no current trace inside a step | Calls to the database and to DVSA would lose the request that they belong to. The recordings leave the trace header out, so they could not show this | Set the trace again in each step |

We run it the `Lockstep` way: the steps run in the call itself. The default starts a background task for each question, which we do not need. Both wait for a step that is still working when the person leaves, and `NoStepIsStillWorking_WhenThePersonHasLeft` checks that.

**One small difference, on purpose.** When the person leaves after the last check of a step, or between two steps, the run now ends there. Before, it went on to an answer that nobody got. The log can then show a request that was cancelled in place of one that was answered.

Its own traces stay off. `TheFrameworkWritesNoTraceAndNoLog` fails when anybody adds `WithOpenTelemetry`.

## Tests

| Criterion of #672 | Test |
| --- | --- |
| The recordings are unchanged | `AiRecordingTests` |
| Our errors reach the page as today | `AnErrorInTheSpecialist_ComesBackAsItself`, `AnErrorWhileAnEventIsSent_ComesBackAsItself` |
| A person who leaves ends the run, and it is recorded as today | `APersonWhoLeaves_EndsTheSpecialist`, and the recordings `leaves-while-choosing` and `leaves-while-picking-facts` |
| No trace and no log of a question | `TheFrameworkWritesNoTraceAndNoLog` |
| Memory | `make measure-memory`, in [PRODUCTION.md](../../architecture/PRODUCTION.md#memory) |
| The journeys | `make e2e-journeys` |

## Not in this change

- Rewriting a follow-up question: [#673](https://github.com/olaheavy-dev/kerbscope/issues/673).
- Checkpoints, which save a paused run: a later step of #653.
