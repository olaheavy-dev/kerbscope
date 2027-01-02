# Kerbscope.Agents

Governed hub-and-spoke multi-agent orchestration and shared agent harness for Kerbscope, following Modules 11 (Agent Harness Engineering) and 12 (Governed Multi-Agent System) of Rahul Sahay's *Production Agentic AI with .NET & React* course on `.NET 11`.

## Specialist Agents (Least-Privilege Tool Allowlists)

| Agent ID | Name | Allowed MCP Tools |
| :--- | :--- | :--- |
| `mot-history-analyst` | Kerbscope MOT & History Analyst | `dvla_ves_lookup`, `dvsa_mot_history`, `verify_mileage_and_ulez`, `lookup_obd_code`, `search_uk_knowledge` |
| `mechanic-quote-auditor` | Kerbscope Mechanic Quote Auditor | `verify_quote_math`, `dvsa_mot_history`, `lookup_obd_code`, `search_uk_knowledge` |
| `consumer-rights-specialist` | Kerbscope UK Consumer Rights Specialist | `verify_cra_eligibility`, `search_uk_knowledge` |
| `advocate-letter-drafter` | Kerbscope Advocate & Letter Drafter | `verify_cra_eligibility`, `search_uk_knowledge`, `dvla_ves_lookup` |

## Answers

Code turns tool results into checked facts and writes every sentence. A configured AI (Claude Haiku 5.5) only returns the ids of the facts to show. Code puts every warning first in every answer, with the AI or without it ([decision 0006](../../../docs/decisions/0006-warnings-first-answers.md)).

Both calls to the AI, the one that chooses the specialist and the one that chooses the facts, are agents of Microsoft Agent Framework (`AiAgent`). The framework adds no tool, history, second call, log or trace of its own ([decision 0011](../../../docs/decisions/0011-full-rag-on-agent-framework.md), which keeps this rule of 0010).

The path of a question is a workflow of the same framework (`QuestionWorkflow`): understand the question, then ask one specialist or reply in our own words. The same rule covers it ([plan](../../../docs/superpowers/plans/2027-01-02-question-workflow.md)).

A question can bring the last 3 questions of the open chat (`history`), so that the AI understands a follow-up. `EarlierQuestions` cleans and limits them. They are never evidence, never choose a car and are never saved ([plan](../../../docs/superpowers/plans/2026-12-30-chat-memory.md)). The checked fact of the earlier question can stand in a part of its own, `earlier`, first or under the answer ([plan](../../../docs/superpowers/plans/2026-12-31-earlier-fact-first.md)).

## Governance & Endpoints

- `GET /v1/assistant/harness`: Exposes server-owned runtime budgets (`MaximumRunDurationSeconds`, `MaximumConversationMessages`, `MaximumAvailableTools`, `MaximumToolIterations`) and MCP allowlist.
- `GET /v1/assistant/agents`: Exposes `Kerbscope Orchestrator`, `MaximumHandoffs = 1`, and the 4 specialists with their effective intersected tool allowlists.
- `POST /v1/assistant/run`: Routes to one specialist (`SpecialistChooser` asks Claude Haiku 5.5, which can also say that a question is not about used cars or is only a greeting: the status is then `OffTopic` or `Greeting`, code writes the reply, and nothing is checked or saved; when it cannot choose, the status is `TopicNeeded` and the caller sends the question again with `topic` set to `History`, `Quote`, `Rights` or `Letter`), executes inside `KerbscopeAgentHarness` with fail-closed preflight checks and HITL policy guards, and returns typed tool receipts, OGL 3.0 citations, and lifecycle events.
