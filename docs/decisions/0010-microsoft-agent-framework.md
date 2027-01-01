# 0010. Use Microsoft Agent Framework for the calls to the AI

Date: 2026-12-30
Status: Superseded by [0011](0011-full-rag-on-agent-framework.md)

## Context

Kerbscope calls the AI at most twice for a question: once to choose the specialist, and once to choose which checked facts to show. Our own code did both calls through `IChatClient`. On 30 December 2026 the owner decided: "Please use MAF" ([#487](https://github.com/olaheavy-dev/kerbscope/issues/487)). MAF is [Microsoft Agent Framework](https://learn.microsoft.com/agent-framework/overview/).

Each request to the AI, each event on the page, the daily limit and the privacy of a question must stay as they are. So we first recorded 58 kinds of question on the old code (`AiRecordingTests`), and then tried the framework on a copy.

## Decision

1. Both calls are a `ChatClientAgent` from `Microsoft.Agents.AI` 1.29.0. The specialist chooser is one agent, and the fact chooser is the other.
2. Each agent uses our metered client as it is (`UseProvidedChatClientAsIs`), and gets no tools, no logger and no tracing. We pass no session, so the framework makes a new one for each run and it is thrown away after. No history goes from one run to the next.
3. Our two chat clients read the instructions that an agent sends (`ChatOptions.Instructions`). Before, one would have dropped them and the other would not have counted their cost.
4. Our code keeps the rest: every sentence and figure, taking plates out, the daily limit, the records of calls, which tools each specialist may use, and at most one handover. The AI still only chooses from fixed lists ([0006](0006-warnings-first-answers.md)).
5. Workflows: not now. The path from question to specialist stays a `switch` in `KerbscopeMultiAgentOrchestrator`.

The owner decided to use the framework, which covers points 1 to 4. Point 5 is our recommendation. The owner has been told, and can change it. We look again when a run must pause for a saved approval, or when an AI picks its own tools.

## Consequences

- All recordings stayed the same (58 in the trial, 59 now), with two AI calls for a question as before. A recording compares every request, event, record and log line of ours, with these exceptions: run ids, times and durations are made alike, spaces at the end of a line are cut, the `traceparent` header is left out, and the instructions are kept as their length and SHA-256.
- A question allocates about 1,953 KB of memory in place of 1,890 KB (3% more). The time did not change by more than the noise, at about 1 ms without the AI's own time.
- The published API grows from 14.2 MB to 17.3 MB. The package brings in parts that we do not use, such as a tokenizer and an evaluation library. Their licences are MIT, and BSD 3-Clause for `Google.Protobuf`.
- **Nobody may add `UseOpenTelemetry` to these agents.** With it, and with `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT=true` on the server, the question went into a trace. Without it, the same setting changed nothing. `TheFrameworkWritesNoTraceAndNoLog` fails when anybody adds the framework's tracing, or its logging of messages, whatever the settings are.
- The recordings cannot show everything: our client does not send tools to the AI, so a tool that the framework adds would not be in them. `TheAgentAddsNothingToAQuestion` and `AnAiThatAsksForAToolGetsNoSecondCall` check the tools, the history and the number of calls.
- An update of the framework has to pass all of these tests.

## Alternatives considered

- **Agents and a workflow.** This also kept all 58 recordings. But it adds about 35 lines, one more package (1.0 MB) and about 115 KB for each question. It also ends quietly when the person leaves, and wraps our errors in its own, so we need code to undo both. What we get is a drawing of the paths made from the code. The [overview](https://learn.microsoft.com/agent-framework/overview/) recommends a workflow when "The process has well-defined steps" and when "Multiple agents or functions must coordinate". That is close to our case, so a workflow would be a fair use of the framework. We say "not now" because of these measured costs, for one choice between a few paths that a `switch` already makes.
- **Keep our own code only.** It is the smallest, but the owner chose the framework.
- **Let the framework keep the chat history, call tools and write traces.** Our rules limit what is sent, and forbid questions in traces, so our own code does these.

## Sources

- The owner's decision, and what must stay the same: https://github.com/olaheavy-dev/kerbscope/issues/487
- Overview: https://learn.microsoft.com/agent-framework/overview/
- How an agent calls its client: https://learn.microsoft.com/agent-framework/agents/agent-pipeline
- Traces and private text: https://learn.microsoft.com/agent-framework/agents/observability
- Workflows: https://learn.microsoft.com/agent-framework/workflows/
- The source of the version in use, because the reference pages showed an older one: https://github.com/microsoft/agent-framework/tree/dotnet-1.29.0
- The packages: https://www.nuget.org/packages/Microsoft.Agents.AI/1.29.0 and https://www.nuget.org/packages/Microsoft.Agents.AI.Workflows/1.29.0
- The figures: our trial on 30 December 2026, three rounds of 1,500 questions on one Mac, with a stand-in for the AI. The [plan](../superpowers/plans/2026-12-30-agent-framework.md) has them all.
