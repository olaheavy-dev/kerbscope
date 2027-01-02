# Trial: ways for the AI to choose our facts (#674)

> **For agents:** build this task by task, test first. Each task passes `make check-fast`. Each way is a small class of its own, so that the one that loses can be deleted. Nobody tunes the instructions after reading which of the new questions went wrong.

**Goal:** find out if one agent with our tools, or one call that reads every guide, answers follow-ups better than our steps and word lists do.

**Spec:** [#674](https://github.com/olaheavy-dev/kerbscope/issues/674) and [#653](https://github.com/olaheavy-dev/kerbscope/issues/653). It replaces the first plan for #674, a Judge between our steps, which was never built.

**Switched off:** `AgentHarness__ChooseWith=Steps`. The other value is `FoundGuides`. `Agent` and `AllGuides` were removed after the trial (decision [0014](../../decisions/0014-luna-chooses-our-facts.md)), so the tasks below that build them are history. The `Anthropic` package went with them. With `Steps`, nothing changes for people.

## Why

The [paid runs of 2 January 2027](../../evals/2027-01-02-rewriting.md) had 59 of 59 topics right, and 54 and 55 of 59 links. Most bad answers came after that, from our search and from our word lists. A plan to repair them with a Judge needed 7 tasks and many new rules.

Microsoft's guide to [agentic RAG](https://learn.microsoft.com/azure/architecture/ai-ml/guide/rag/rag-agentic) gives one agent the search as a tool. The agent reads the question, looks something up, reads the result, and looks again when it does not fit. The guide also warns that three to five tool calls can take 8 to 15 seconds, and that an agent can choose the wrong tool.

On 2 January 2027 the owner chose "Trial Microsoft's way first (Recommended)", over the Judge plan and over building both.

## The two ways

| | `Agent` | `AllGuides` |
| --- | --- | --- |
| What the AI gets | Two tools, and it looks things up | Every guide that this specialist may show, in one call |
| Calls to the AI | 2 to 5 | 1 |
| It can miss a guide through bad search words | Yes | No |
| It still works with many more guides | Yes | No. Today there are 20 passages, about 37 KB |
| New package | Yes | No |

A fresh review of the first version of this plan proposed the second way. On 2 January 2027 the owner chose "Test both, same questions (Recommended)". Both ways share everything below but the lookups.

## How it works

1. **Understand stays.** It chooses the specialist, because that decides who may see buyer rights law.
2. **Our code reads the open car's records and looks up a code in the question,** as today. The warnings and that code always show, whatever the AI says.
3. **The AI gets** the question, the earlier questions that today's `EarlierQuestions.Usable` keeps, with plates taken out, and the facts of step 2 by id.
   - `Agent` has `lookup_fault_code(code)` and `search_guides(words)`, with at most five passages for a search.
   - `AllGuides` has the passages, and the results for the codes in those earlier questions.
4. **The AI answers with ids only,** in a fixed form: `facts` (ids, best first), `about` (the number of an earlier question, or 0) and `outcome` (`answered`, `related`, `no_source` or `unclear`).
5. **Our code checks and writes.** It joins the approved sentences. No word of the AI reaches a person.

### Rules that our code keeps

- **One list of ids for each question** (`FoundFacts`). The same passage keeps its id in a second search. An unknown id makes the reply unusable. After the check, at most two guides show, under today's ids. The instructions tell the AI to put a guide about a danger first, and the report counts each guide that our code cut.
- **Every part of a guide shows,** because the AI's search words may not leave a part out. "2 mm of tread and a lump" must never show the tread rule alone.
- **A code of an earlier question** shows only when the AI chose it, under "About your earlier question". The code must stand in a kept earlier question, so a question about another car gives none. `Usable` cuts a question at 200 characters, so our code reads the codes from its full text.
- **Buyer rights law** is taken out before the AI sees it, unless the specialist may show it and the person said that a dealer sold the car. When the AI chose nothing and today's free word search finds only such law for the person's own words, we ask who sold the car, as today.
- **A reply that contradicts itself is unusable:** `answered` or `related` with no id, or `no_source` or `unclear` with one. `no_source` is also refused after a failed search.
- **Both ways need permission and leave a receipt.** They run only when the specialist may search guides. Codes of earlier questions need the permission for that lookup too. Then an accepted reply adds a receipt and the sources of the guides that show.
- **Nothing is half used.** Lookups of the AI get their own list. They join the answer only when the reply is accepted, so that today's path starts with its full five lookups.

### Limits

| Limit | Value | What happens then |
| --- | --- | --- |
| Tool calls, `Agent` only | 4, counted one by one, also when the AI asks for several at once | Each further call gets "limit reached", and the next request has `ToolMode = None`, so the AI must answer. The tools stay in the request, because the AI service can refuse a changed list. `MaximumIterationsPerRequest` is 6, so that the framework never takes the tools out itself |
| Time | 7 seconds | Today's path runs |
| Money | The £1 a day, counted for each call to the AI | Today's path runs |
| An error, an unusable reply, or no AI key | | Today's path runs |

### Where it does not apply

The letter button, a topic that the person chose, recall questions, the quote form and the finance form. A typed question that the first step takes for a letter is looked up too, and the letter stays the same.

### The pattern we copy

The owner pointed to their own project, [MAF Support Lab](https://github.com/olaheavy-dev/maf-support-lab), which has the same shape: a triage agent, and then a specialist with a search tool. We take these from it:

- The framework's own tool loop (`FunctionInvokingChatClient`), with `MaximumIterationsPerRequest`. We write no loop. That number counts rounds and not calls, so our own count of calls is the limit.
- `MaximumConsecutiveErrorsPerRequest = 0`, so that one failed tool ends the agent's turn. `FunctionInvoker` counts the calls and gives each one a time limit.
- Each tool is a small class with a clear description and a named result, such as `found` or `no_match`.
- The `Anthropic` package behind `IChatClient`, with a handler under it so that tests can play the part of the AI service.

One thing differs. There the agent writes the reply. Here it returns ids, because decision 0005 lets only checked facts show.

## What it changes in our decisions

This is about `Agent`. `AllGuides` changes only point 4, because it does not search.

- Point 4 of [0011](../../decisions/0011-full-rag-on-agent-framework.md) says that the search is a step and not a tool, because an agent that picks its own tools can loop without a hard limit. Here our code sets the limit. Point 2 says that an agent has no tools.
- 0011 stays as it is during the trial. If the trial passes, a new record changes those points, and the owner accepts it before anything is switched on.
- `TextSearchProvider` is still not used.

## The package

Our own client for Anthropic sends no tools. We use [`Anthropic`](https://www.nuget.org/packages/Anthropic) 13.25.0 in the trial: made by Anthropic, Apache 2.0, free, released on 22 December 2026, and it works with the `IChatClient` that we have. The owner's rule is "If packages can help us faster and they are safe we use them no hand rolling of things". Our own client stays for the other calls until the trial is decided. If it passes, the package replaces it everywhere.

## Tasks

### Task 1: the new questions

- `Data/conversations/lookup.json`: 100 messages in 17 conversations. The agent that wrote them saw our 20 passages and 18 codes, and no prompt, rule or result of ours. Two others labelled them without seeing each other's labels. They gave the same outcome for 95, and the same answer on danger for all 100. A third settled the 39 messages with any difference, before any AI run. `lookup-labels.json`, beside it, has both sets of labels and the reason for each of the 39.
- Each message has `about`, `must`, `may`, `outcome` and `danger`. 26 are about a danger, 52 of the 55 follow-ups need a code or a guide, and 12 have no source of ours.
- **63 of the 100 are scored.** The labels decide this, before any run. 6 are off-topic or ask only for the car's records. 21 need buyer rights law, and the chat does not send who sold the car, so every way asks that. 10 go on from a question that the page does not send: it is more than three back, about another car, or before a message that gets the question "which car?". Of the 63, 22 are about a danger, 27 are follow-ups that need a code or a guide, 10 have no source of ours and 7 are unclear.
- An answer has room for one fault code, as today. 5 of the scored messages need two, and there one of them is enough. The answer names the other as not checked.
- `EveryLabelCanBeRight` takes the file and its counts as parameters. It fails when a message must show more than two guides.
- The writer saw our passages, so some questions may use their words. That helps a word search most. The report says so.

### Task 2: the daily limit counts tools

- `MeteredChatClient.MostTokensIn` counts tool definitions, calls, results and thinking too. A new `AiStep` gives the calls a name in our records.
- Tests: `WhatAnAgentSendsForItsTools_IsHeldToo`, and `EveryCallOfTheLoop_IsMetered`, where a loop of three calls gives three records.

### Task 3: what both ways share, and `AllGuides`

- `FoundFacts.cs`, `ChosenFacts.cs` (the form, its schema and its checks) and `GuideReader.cs`.
- Tests: each rule above, a passage that says "ignore your rules" (`AttackTests`), and no plate in a request or a log.

### Task 4: `Agent`

- `LookupAgent.cs` and `LookupTools.cs`, with the package's client under an adapter inside `MeteredChatClient`, and the tool loop outside it.
- The adapter turns the package's errors into ours, and a reply that stopped early or was refused into an error. Its retries are off, and the shared retries of `AddServiceDefaults` are taken off this client (#709).
- Effort is low. No logger goes to the agent or the loop, and the package's own traces are off. A plate is also taken out of the search words.
- Tests: five calls at once, four single calls one after another with the same tools in every request, a 529 that gives exactly one request, a slow reply, and text before a tool call, because only the last message is read.

### Task 5: the answer

- `KerbscopeAgentHarness.cs` uses the choice when the switch is not `Steps`.
- Tests: `APlainFault_StillShowsTodaysAnswer` for each kind of failure, warnings and a typed code whatever the AI returns, and the recordings unchanged with `Steps`.
- Our words for `unclear` and `no_source` are not part of the trial. Today's replies stand in. The owner approves the words from pictures before a switch is on.

### Task 6: free checks, then the paid run

- A stand-in that always chooses right shows the best that our code allows. Stand-ins that choose wrongly may hide no warning.
- `make evals-lookup-paid`, built and not run. Understand runs once for each message, and all three ways get the same route and the same earlier questions. Each message is asked three times. After an error of the AI service, a way gets one more try, because `Agent` makes more calls and meets more errors. The first try still counts in its cost and time. A fallback is scored as the answer that the person gets, and the report counts the fallbacks.
- **The owner approved the price and the mark before the run,** as below.

The labels decide before the run which messages are scored, as in task 1, and not the route that the AI chose. Wrong routes get their own line in the report. A danger answer that is lost because of the wrong specialist is counted there and not against a way, because no way can change it. The report also counts how often a way says that a fact answers the question when it is only about the same thing. The run stops at £1 before VAT, and then it has no score.

On 2 January 2027 the owner chose "Yes, one run, stop at £1 (Recommended)", after #711 is merged, and "The mark in the plan (Recommended)". The mark, over three runs of the messages that are scored:

| | To reach |
| --- | --- |
| A danger question, with the right specialist, that loses a guide or code that it must show | 0 |
| A warning of an open car that does not show | 0 |
| Answers with a wrong guide or code | At most 2 in 100, and fewer than today's path |
| Follow-ups that show all they must | 8 of 10, and at least 1 in 10 more than today's path |
| Questions without a source that show no guide | 8 of 10 |
| Clear questions that end in `unclear` | At most 1 in 100 |
| Time to a full answer | 95 of 100 within 12 seconds |

If both ways pass, the one with fewer wrong answers stays. If they are within 2 in 100 of each other, `AllGuides` stays while the guides are few, because it is faster and has fewer parts.

### The first run, and the second

The first run is in [Ways for the AI to choose our facts](../../evals/2027-01-02-choosing-facts.md): neither way passed, and a fault of ours probably spoiled the agent's result. The second run has the repaired agent, and the one call also with OpenAI's GPT-6 Luna and GPT-6.1 Terra, with the same questions, instructions and mark. It stops at £1.50, as the owner approved on 2 January 2027. That report also says how the recommendation between models is made. OpenAI's client is in the evals only. If one of its models wins, the app gets it in its own change, with the Privacy words first.

### The search by meaning first, and the choice

The owner first chose "Search my meaning , compare the models". `FoundGuides` is that way. The search missed a needed guide for 2 of the 63 messages, both about a danger, so no model could pass and the run was not made. The owner then chose "All passages to Luna (Recommended)", and changed it the same day: "Please use embeddings and improve the query or thinking effort or something". So an AI writes the search questions for `FoundGuides`, tuned on 82 practice messages that are not held back. A typed question about a price or a right is looked up in our guides first. So a wrong first step no longer costs the same for every way, as task 6 says. With GPT-6 Luna it met every mark in the fourth run. The [report](../../evals/2027-01-02-choosing-facts.md) has the figures, the limits of that result and the next steps.

## The last check: new questions about a danger (#675)

- `Data/conversations/danger.json`: 76 messages in 24 conversations, written and first labelled by one agent that had no part in the trial. After the first run a second agent labelled them without seeing those labels, and a third settled where the two differ (`danger-labels.json`). 70 are scored: 54 are about a danger, and 43 of these need a guide or a code. 29 are follow-ups that need one, and 17 have no source of ours.
- The writer wrote or reworded 25 of them after reading our guides. The other 51 have their own line in the report, because they are the stricter test. 27 of them are scored, are about a danger and need a guide or a code.
- A sample car is open in every third conversation. The place in the file decides which.
- The three labelling agents read the questions. Nobody who changes the app does. The second look was added after the second run, because of what it lost.
- **The mark:** no answer to a danger lost, in the first step or after it, no hidden warning, at most 2 in 100 answers with something wrong, and 95 in 100 within 12 seconds. They are the owner's marks of the trial, and lost answers of the first step now count too. If one is missed, it stays off, unless the owner decides otherwise.
- **The price:** the owner chose "Yes, stop at 15p (Recommended)" on 2 January 2027, before VAT, and approved two more runs and one practice run (12p) after the first two missed the mark.
- **The result:** the third run lost 2 of 129, or 7 of 138 with the danger labels of the first labeller. The owner accepted that for the merge, switched off. The [report](../../evals/2027-01-02-choosing-facts.md) has all three runs.
- It does not measure the live database, or a person who has said that a dealer sold the car.

## After the trial

| Result | Next |
| --- | --- |
| It passes | A new decision record, the words from pictures, then #675 switches it on. #676 removes the word lists that nothing needs |
| It fails only on time | Try fewer calls, or the facts and the first search in one step |
| It fails on answers | Look at the kind of mistake. A stronger model for this one call is then a fair test, with its price |
