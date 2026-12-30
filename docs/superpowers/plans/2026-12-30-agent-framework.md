# The AI calls go through Microsoft Agent Framework (#487)

> **For any coding agent:** follow AGENTS.md: tests first, a fresh review, then the pull request.

**Goal:** the two calls to the AI run as agents of [Microsoft Agent Framework](https://learn.microsoft.com/agent-framework/overview/). A person and the bill see no difference.

## Decided

The owner chose the framework on 30 December 2026: "Please use MAF". [Decision 0010](../../decisions/0010-microsoft-agent-framework.md) says what we use and what stays ours. It is proposed until the owner has seen the part about workflows.

## How it works

1. A question comes in. Our rules choose the specialist when they can: a topic button, a letter or the lines of a quote.
2. If not, the **specialist chooser** agent picks one from a fixed list, or says "off topic", "greeting" or "unclear".
3. The specialist's tools run, in our code. The **fact chooser** agent picks from the checked facts by their ids.
4. Our code writes the answer.

An agent here is a name, its instructions and our metered chat client. `AiAgent.Create` makes one for each call, because the instructions depend on the question. We tried one run for each reply (`RunAsync`): the page never shows the AI's own words, so there is nothing to stream to it. Our client still streams from the AI service.

## What changes

| File | Change |
| --- | --- |
| `Llm/AiAgent.cs` | New, about 20 lines: makes an agent that adds nothing of its own |
| `SpecialistChooser`, `KerbscopeAgentHarness` | The loops that put the reply together go. `RunAsync` replaces them |
| `AnthropicChatClient` | Sends `ChatOptions.Instructions` as the system text |
| `MeteredChatClient` | Counts `ChatOptions.Instructions` in the most that a call can cost |

## Results of the trial

Three versions of the same code, each with a stand-in for the AI:

| | Before | Agents | Agents and workflow |
| --- | --- | --- | --- |
| Recordings that stay the same | 58 of 58 | 58 of 58 | 58 of 58 |
| AI calls for a question | 2 | 2 | 2 |
| Memory allocated for a question | 1,890 KB | 1,953 KB | 2,067 KB |
| Middle time of a question, best to worst round | 0.95 to 1.07 ms | 0.92 to 0.97 ms | 1.12 to 1.42 ms |
| Published API | 14.2 MB, 40 libraries | 17.3 MB, 48 | 18.3 MB, 49 |
| Lines of code in `src`, net | | +3 | +38 |

The computer was shared, so differences in time below about half a millisecond mean little.

We also listened to every log at its most detailed level and to every trace, with the setting that records messages turned on. There was no question, plate, answer or key in them, and the framework itself wrote nothing. To check that the test can find a leak, we turned the framework's tracing on: the question was then in a trace.

## Tests

- `AiRecordingTests` stays as it is. It fails on a change of one token or one letter of the instructions.
- New: every log and trace for a question, with the setting for messages on, has no question, plate or answer.
- New: the metered client counts an agent's instructions, and the Anthropic client sends them.
- Stand-ins for the AI in the unit tests must also give a whole reply, not only a stream (11 places). Seven tests must read the instructions from the options, with the same text expected. No check gets weaker.
- The journeys pass with no change.

## Not in this change

- A workflow. Decision 0010 says why, and when to look again.
- A paid run. It needs the owner's yes, and the requests are the same, so the old scores still count.
- Noticed: the harness and `AnswerCards` read the computer's own clock, not the one that tests can set. So the recordings use a day in 2090.
