# The AI calls go through Microsoft Agent Framework (#487)

> **For any coding agent:** follow AGENTS.md: tests first, a fresh review, then the pull request.

**Goal:** the two calls to the AI run as agents of [Microsoft Agent Framework](https://learn.microsoft.com/agent-framework/overview/). A person and the bill see no difference.

## Decided

The owner chose the framework on 30 December 2026: "Please use MAF". [Decision 0010](../../decisions/0010-microsoft-agent-framework.md) says what we use and what stays ours. Leaving workflows out is our recommendation, which the owner has been told and can change.

## How it works

1. A question comes in. Our rules choose the specialist when they can: a topic button, a letter or the lines of a quote.
2. If not, the **specialist chooser** agent picks one from a fixed list, or says "off topic", "greeting" or "unclear".
3. The specialist's tools run, in our code. The **fact chooser** agent picks from the checked facts by their ids.
4. Our code writes the answer.

An agent here is a name, its instructions and our metered chat client. `AiAgent.Create` makes one for each call, because the instructions depend on the question. Each call is one run that gives the whole reply (`RunAsync`): the page never shows the AI's own words, so there is nothing to stream to it. Our client still streams from the AI service.

## What changes

| File | Change |
| --- | --- |
| `Llm/AiAgent.cs` | New, about 20 lines: makes an agent that adds nothing of its own |
| `SpecialistChooser`, `KerbscopeAgentHarness` | The loops that put the reply together go. `RunAsync` replaces them |
| `AnthropicChatClient` | Sends `ChatOptions.Instructions` as the system text |
| `MeteredChatClient` | Counts `ChatOptions.Instructions` in the most that a call can cost |
| `RecordingChatClient` in the evals | Also notes a whole reply. Without this, a paid run would have noted nothing |

## Results of the trial

Three versions of the same code, each with a stand-in for the AI:

| | Before | Agents | Agents and workflow |
| --- | --- | --- | --- |
| Recordings that stay the same ([what is compared](../../decisions/0010-microsoft-agent-framework.md#consequences)) | 58 of 58 | 58 of 58 | 58 of 58 |
| AI calls for a question | 2 | 2 | 2 |
| Memory allocated for a question | 1,890 KB | 1,953 KB | 2,067 KB |
| Middle time of a question, best to worst round | 0.95 to 1.07 ms | 0.92 to 0.97 ms | 1.12 to 1.42 ms |
| Published API | 14.2 MB, 40 libraries | 17.3 MB, 48 | 18.3 MB, 49 |
| Lines of code in `src`, net | | +3 | +38 |

The computer was shared, so differences in time below about half a millisecond mean little.

We also listened to every log at its most detailed level and to every trace, with the setting that records messages turned on. There was no question, plate, answer or key in them, and the framework itself wrote nothing. To check that the test can find a leak, we turned the framework's tracing on: the question was then in a trace.

## Tests

We broke each of these on purpose once, and saw the test fail.

The chat memory (#63) changed after the first recordings, so we recorded again on the chat memory alone, with no framework. The code with the framework gives the same. What the memory changed:

- Every answer now has `goesOnFrom`, the number of the earlier question that it went on from, or null. That is the only change in 51 recordings.
- In `follow-up-linked`, `follow-up-finds-a-guide-alone`, `follow-up-finds-nothing-alone` and `follow-up-no-car-open`, `goesOnFrom` is 1. In the last two and in `follow-up-in-a-row`, the search of our guides now also comes before the fault code.
- In `follow-up-in-a-row`, the request that chooses the facts changed. The page did not say where the chain started, so the AI gets the question before, and not the first one. `follow-up-in-a-row-with-its-start` is new, and says it.
- No request that chooses the specialist changed.
- On 31 December 2026, `follow-up-finds-a-guide-alone` was recorded again for #488. The fault code is now looked up there too, so the request that chooses the facts and the answer have it.
- The same day, the follow-up recordings were made again for #590: `follow-up-linked`, `follow-up-finds-a-guide-alone`, `follow-up-finds-nothing-alone`, `follow-up-in-a-row`, `follow-up-in-a-row-with-its-start` and `follow-up-no-car-open`. A fault code of an earlier question now has a part of its own, and only for a question that names nothing. When it comes first, the AI is not asked to choose facts.

| What must stay true | Test |
| --- | --- |
| The requests and the page's events are the same, for 59 kinds of question | `AiRecordingTests`, with no recording changed by the framework |
| An agent's instructions are sent | `AnAgentsInstructionsAreSentAsTheSystemText` |
| An agent's instructions are counted in the cost | `AnAgentsInstructionsCostAsMuchAsTheSameWordsInAMessage` |
| The framework writes no trace and no log, whatever the settings are | `TheFrameworkWritesNoTraceAndNoLog` |
| No history and no tool | `TheAgentAddsNothingToAQuestion` |
| One call for each run, also when the AI asks for a tool | `AnAiThatAsksForAToolGetsNoSecondCall` |

The recordings alone could not show the last two. Our client does not send tools to the AI, and with no tool the framework's own loop does the same as ours.

Stand-ins for the AI in the tests and the evals now also give a whole reply (16 places). Those that look at the instructions read them from the options. The expected text is the same. Two of those tests would have passed while they checked the wrong text: the AI that repeats its instructions, and the one that compares the instructions with the test questions.

## Not in this change

- A workflow. Decision 0010 says why, and when to look again.
- A paid run. It needs the owner's yes, and the requests are the same, so the old scores still count.
- The harness and `AnswerCards` read the computer's own clock, not the one that tests can set ([#493](https://github.com/olaheavy-dev/kerbscope/issues/493)). So the recordings use a day in 2090.
