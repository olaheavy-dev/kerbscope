# Trial: one agent that looks things up (#674)

> **For agents:** build this task by task, test first. Each task passes `make check-fast`. Nobody tunes the instructions after reading which of the new questions went wrong.

**Goal:** find out if one agent with our tools answers follow-ups better than our steps and word lists do.

**Spec:** [#674](https://github.com/olaheavy-dev/kerbscope/issues/674) and [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). It replaces the first plan for #674, a Judge between our steps, which was never built.

**Switched off:** `AgentHarness__LookupAgent=false`. With it off, nothing changes for people.

## Why

The [paid runs of 2 January 2027](../../evals/2027-01-02-rewriting.md) had 59 of 59 topics right, and 54 and 55 of 59 links. Most bad answers came after that, from our search and from our word lists. A plan to repair them with a Judge needed 7 tasks and many new rules.

Microsoft's guide to [agentic RAG](https://learn.microsoft.com/azure/architecture/ai-ml/guide/rag/rag-agentic) gives one agent the search as a tool. The agent reads the question, looks something up, reads the result, and looks again when it does not fit. The guide also warns that three to five tool calls can take 8 to 15 seconds, and that an agent can choose the wrong tool.

On 2 January 2027 the owner chose "Trial Microsoft's way first (Recommended)", over the Judge plan and over building both.

## How it works

1. **Understand stays.** It chooses the specialist, because that decides who may see buyer rights law.
2. **Our code reads the open car's records,** as today. Its warnings always show, whatever the agent says.
3. **The agent gets** the question, the earlier questions with plates taken out, the car's facts by id, and two tools:
   - `lookup_fault_code(code)`, only for a code that the person typed in this chat
   - `search_guides(words)`, which returns at most five passages, each with an id
4. **The agent answers with ids only,** in a fixed form: `facts` (ids, best first), `about` (the number of an earlier question, or 0) and `outcome` (`answered`, `related`, `no_source` or `unclear`).
5. **Our code checks and writes.** An id that no tool returned in this question makes the whole reply unusable. Our code adds the warnings and joins the approved sentences. No word of the agent reaches a person.

### Limits

| Limit | Value | What happens then |
| --- | --- | --- |
| Tool calls | 4 | No more tools are offered, and the agent must choose |
| Time for the agent | 10 seconds | Today's path runs |
| Money | The £1 a day, counted for each call to the AI | Today's path runs |
| An error, an unusable reply, or no AI key | | Today's path runs |

"No source" shows only when the agent said so after a search that worked. An error never becomes "no source".

### Where it does not apply

Letters, recall questions, the quote form and the finance form. The trial covers the MOT and history specialist, and a question on buyer rights when the seller is known.

### The pattern we copy

The owner pointed to their own project, [MAF Support Lab](https://github.com/olaheavy-dev/maf-support-lab), which has the same shape: a triage agent, and then a specialist with a search tool. We take these from it:

- The framework's own tool loop (`FunctionInvokingChatClient`), with `MaximumIterationsPerRequest` as the limit. We write no loop.
- `MaximumConsecutiveErrorsPerRequest = 0`, so that one failed tool ends the agent's turn, and a time limit for each tool through `FunctionInvoker`.
- Each tool is a small class with a clear description and a named result, such as `found` or `no_match`.
- The `Anthropic` package behind `IChatClient`, with a handler under it so that tests can play the part of the AI service.

One thing differs. There the agent writes the reply. Here it returns ids, because decision 0005 lets only checked facts show.

## What it changes in our decisions

- Point 4 of [0011](../../decisions/0011-full-rag-on-agent-framework.md) says that the search is a step and not a tool, because an agent that picks its own tools can loop without a hard limit. Here our code sets the limit. Point 2 says that an agent has no tools.
- 0011 stays as it is during the trial. If the trial passes, a new record changes those points, and the owner accepts it before anything is switched on.
- `TextSearchProvider` is still not used.

## The package

Our own client for Anthropic sends no tools. We use [`Anthropic`](https://www.nuget.org/packages/Anthropic) 13.25.0 in the trial: made by Anthropic, Apache 2.0, free, released on 22 December 2026, and it works with the `IChatClient` that we have. The owner's rule is "If packages can help us faster and they are safe we use them no hand rolling of things". Our own client stays for the other calls until the trial is decided. If it passes, the package replaces it everywhere.

## Tasks

### Task 1: the new questions

- `Data/conversations/lookup.json`: about 95 messages in 16 to 18 conversations, written by an agent that saw no prompt, rule or result of ours. Two other agents label each message without seeing each other's labels: what must show, what may show, and the outcome. Differences are settled and listed before any AI run.
- `EveryLabelCanBeRight` takes the file and its counts as parameters.

### Task 2: the daily limit counts tools

- `MeteredChatClient.MostTokensIn` counts only the text of a message. It must also count tool definitions, tool calls and tool results, or the limit holds back too little money.
- Tests: `AToolResult_IsCounted`, `AToolDefinition_IsCounted`, and `EveryCallOfTheLoop_IsMetered`, where a loop of three calls gives three records.

### Task 3: the client and the agent

- `LookupAgent.cs`: `Task<LookupAnswer?> AskAsync(...)`. Null means that today's path runs.
- The package's client goes inside `MeteredChatClient`, and the tool loop goes outside it, so that each call is counted. The package's own retries are off, because a retry would not be counted.
- Tests: a made-up id, a code that the person did not type, a fifth tool call, a slow reply, an error, and a passage that says "ignore your rules" (`AttackTests`). No plate leaves our server. No log has the question.

### Task 4: the answer

- `KerbscopeAgentHarness.cs` uses the agent's ids when the switch is on.
- Tests: warnings show whatever the agent returns, buyer rights law stays out when the seller is unknown, and every failure in the table gives today's answer.
- The page's words for `unclear` and `no_source` are not part of the trial. The evaluation reads the outcome. The owner approves the words from pictures before the switch is on.

### Task 5: free checks, then the paid run

- A stand-in that always chooses right shows the best that our code allows. Stand-ins that choose wrongly may hide no warning.
- `make evals-lookup-paid`, built and not run. It runs today's path and the agent on the same questions, and prints totals, seconds and cost.
- **The owner approves the price and the mark before the run.**

The mark to propose:

| | To reach |
| --- | --- |
| A danger question that loses its right guide | 0 |
| A warning of a car that does not show | 0 |
| Wrong guides in all answers | At most 2, and fewer than today's path |
| Follow-ups that show what they need | 8 of 10, and more than today's path |
| Questions without a source that say so | 8 of 10 |
| Time to a full answer | 95 of 100 within 12 seconds |

## After the trial

| Result | Next |
| --- | --- |
| It passes | A new decision record, the words from pictures, then #675 switches it on. #676 removes the word lists that nothing needs |
| It fails only on time | Try fewer calls, or the facts and the first search in one step |
| It fails on answers | Look at the kind of mistake. A stronger model for this one call is then a fair test, with its price |
