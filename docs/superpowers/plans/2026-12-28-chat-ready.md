# Chat ready for launch (batch 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the chat keeps what people type, turns away questions that are not about used cars, learns which answers help, and uses the cheaper AI if it is as good.

**Architecture:** five pull requests, one for each task. Build Tasks 1, 2 and 4 first, which need no paid test. Then Task 3, then Task 5. `status.md` listed #329 first; it is last here for the same reason. Code still writes every word that a person reads (decision 0005). The AI only picks from fixed lists.

**Tech stack:** .NET 11 minimal API, Npgsql, Next.js 16, React 19, Playwright, xUnit. No new package.

**Spec:** issues [#305](https://github.com/olaheavy-dev/kerbscope/issues/305), [#319](https://github.com/olaheavy-dev/kerbscope/issues/319), [#320](https://github.com/olaheavy-dev/kerbscope/issues/320), [#288](https://github.com/olaheavy-dev/kerbscope/issues/288), [#281](https://github.com/olaheavy-dev/kerbscope/issues/281), [#329](https://github.com/olaheavy-dev/kerbscope/issues/329).

## The owner's answers, 28 December 2026

- **Paid tests:** "Yes, up to 90p (Recommended)": up to three topic runs with a limit of 15p each, and one facts run with a limit of 45p, before VAT.
- **Haiku 5.5:** "Switch if it passes (Recommended)". The rule is in Task 5. If one check fails, stop and ask. Later that day, before any run, a review found that a model that picks nearly every fact would pass, and the owner chose "Add the fifth check (Recommended)".
- **Ratings:** kept for "90 days (Recommended)".
- **Wording:** "Use both (Recommended)", for the two replies in Task 3.

## Global constraints

- No question, answer or number plate is logged, saved with a rating, or put in an address.
- No paid call before the owner's yes. Each paid run has its own limit in code, and stops there.
- Made-up cars only, in tests and in the paid questions.
- British English, plain words, no dashes between words. Buttons are at least 44 px high. Nothing overflows at 360 px and 390 px.
- Every page change: look at pictures at 390, 768, 1024 and 1440 px, in light and dark, before the push.
- Each pull request updates `docs/planning/status.md`.

## Review focus

1. A person types before the page is ready: the words stay (Task 1).
2. A person presses Back at once after closing a window: it leaves the chat (Task 2).
3. A vague or badly spelled question about a car: never refused (Task 3).
4. The database is down when a person presses "Yes": the answer stays, and the page says that the rating was not saved (Task 4).
5. Haiku 5.5 thinks until its limit and gives no choice: the person gets every checked fact, as today (Task 5).

---

### Task 1: Typing before the page is ready (#305, #319)

**Cause of #305:** the server sends the form before React starts. Enter then sends the form in the browser's own way, and the page loads again. **#319 may have the same cause:** its test also presses Enter straight after the page opens. That is not proven yet.

**Rule used:** a browser does not send a form on Enter while the form's first submit button is disabled ([HTML standard, implicit submission](https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#implicit-submission)).

**Files:**
- Modify: `frontend/src/components/chat/AskBox.tsx`, `frontend/src/components/chat/ChatPage.tsx`
- Test: `frontend/e2e/early-typing.spec.ts`, `frontend/e2e/compare.spec.ts`, and add the first to `frontend/playwright.safari.config.ts`

Only the box on `/` is in the HTML that the server sends (checked in a production build). Every other form appears after React starts. A test checks that `/` sends one form and `/cases/YP17KRI` sends none, so a new early form cannot come in unseen.

**Interfaces:** `AskBox` takes `isReady: boolean`. `ChatPage` starts it as false, and one layout effect copies the early words and sets it to true. Both must be in one step. A separate hook was tried first, and it emptied the box: React drew the box again before the words were copied.

- [ ] **Step 1:** Write `early-typing.spec.ts`. Hold back every `/_next/static/**/*.js` request with `page.route`. In the box on `/`: type, press Enter, and expect no second page load and the same words in the field. Release the scripts, and expect the words to be there still. Press Enter, and expect the question or the check to start.
- [ ] **Step 2:** Run it in Chromium and in Safari's engine. Expect a failure: the page loads again.
- [ ] **Step 3:** Add `isReady` and set `disabled={busy || !isReady}` on the submit button. The button looks the same while it waits, so nothing flashes. An early Enter does nothing, so the person presses it again.
- [ ] **Step 4:** Run it again. Expect a pass.
- [ ] **Step 5 (#319):** In Chromium an early Enter reloads the page and empties the box, which fits what #319 saw. In Safari's engine this is still a guess. Run "one of the two cars can be changed" 20 times there, on desktop and iPhone, with the processor busy, in three cases: before the fix, after it, and after it with a wait for the enabled button. Record the address and the box at each failure. Close #319 only if the failures before the fix show the reload. Otherwise keep it open with what the trace shows. Then add the wait to every test that presses Enter right after `goto`.
- [ ] **Step 6:** `make check`, then commit `fix: keep what a person types before the page is ready (#305)`.

### Task 2: Back after closing the details (#320)

**Cause, found in the review of this plan:** `dialog.close()` hides the window at once, but the browser sends its `close` event 6 to 15 ms later. `LargeWindow` calls `history.back()` only in that event. A Back in the gap uses the window's own step, so the person stays in the chat. The test failed 10 of 10 times in Chromium, and passed 10 of 10 with a trial fix. For a person the gap is very short, so the bug is rare.

**Fix:** on Close, Escape (`onCancel`) and a press beside the window, set `stepRef` to "leaving" and call `history.back()` first, then `dialog.close()`.

**Files:** Modify `frontend/src/components/DetailsDialog.tsx`. Test: `frontend/e2e/compare.spec.ts`.

- [ ] **Step 1:** Write the cause in #320. Run the test that fails today, and add one each for Escape and a press beside the window, followed at once by Back. Expect `/cases/YP17KRI`. See them fail.
- [ ] **Step 2:** Make the fix. Keep these: every way to close still works, the focus returns to the button, and no number plate goes into the history.
- [ ] **Step 3:** See the tests pass, 20 times each.
- [ ] **Step 4:** Run every e2e test that opens a window, on all three setups and in Safari's engine. Then `make check`, and commit `fix: one press of Back leaves the chat after the details close (#320)`.

Stop after three failed attempts and report. The other tasks do not depend on this one.

### Task 3: Only questions about used cars (#288)

**Files:**
- Modify: `backend/src/Kerbscope.Agents/Orchestrators/SpecialistChooser.cs`, `KerbscopeMultiAgentOrchestrator.cs`, `backend/src/Kerbscope.Agents/Harness/AgentHarnessContract.cs`, `backend/src/Kerbscope.Api/Program.cs` (both places that skip saving `TopicNeeded`)
- Modify: `frontend/src/lib/assistant/topics.ts`, `frontend/src/components/AnswerDetails.tsx`, `ChatCards.tsx`, `ChatPage.tsx` (`announce`)
- Create: `backend/tests/Kerbscope.Evals/Data/routing-scope.json`
- Modify: `backend/src/Kerbscope.Agents/README.md`, and the number of calls in `mk/dotnet.mk` and `PaidEvals.cs`
- Test: `SpecialistChooserTests.cs`, `AgentOrchestratorTests.cs`, `FreeEvals.cs`, `PaidEvals.cs`, an API test with the `StandInAi` pattern of `AiDailyLimitApiTests.cs`, `frontend/journeys/scope.spec.ts`

**Interfaces:**
- `ChooseAsync` returns `Task<RoutingChoice>`, a record with `RoutingChoiceKind Kind` (`Specialist`, `AskPerson`, `OffTopic`, `Greeting`) and `AgentRoutingDecision? Decision`.
- New statuses: `AgentRunStatuses.OffTopic = "OffTopic"` and `AgentRunStatuses.Greeting = "Greeting"`. Neither is saved to a case.
- The AI's list gains `off-topic` and `greeting`. It is the same call, so a question costs no extra call.

**What the AI is told:**
- `off-topic`: nothing in the question is about choosing, buying, owning, repairing or returning a used car. New cars, motorbikes, driving tests and car insurance are off-topic.
- `greeting`: only a hello, a thank you or a goodbye.
- Many people do not name the car. A refund, a complaint, a bill, a bank claim or a letter counts as a car question, unless it is clearly about something else. "Was it written off by an insurer?" is about a car's history.
- Selling a used car counts as owning one.
- When a question may be about a car, choose a specialist. A question with a car part and another part goes to the specialist for the car part.
- The words "Also any question that fits no other specialist" become "Also any other question about a used car".

**What people read:** the owner approved these words on 28 December 2026.
- Off-topic: "We can only help with used cars. You can ask about a car's MOT, a garage quote, your rights or a letter." Since 31 December 2026 it also names a finance offer (#551, [plan](2026-12-31-finance-road-card.md)).
- Greeting: "Happy to help. Enter a number plate, or ask a question about a used car." It fits after "hi", "thanks" and "bye".

The off-topic reply shows the four topic buttons under it. A press on a button must not send the off-topic question again, because "best pizza in Leeds" with the topic "History" would get facts about the car. So each button opens its tool. "Car history and MOT" asks for a number plate, or shows the open car's result. The greeting has no buttons.

- [ ] **Step 1:** Unit tests with a stand-in for the AI: each of the six ids gives the right `Kind`; an unknown id, broken JSON or a timeout gives `AskPerson`; a pressed button never calls the AI; an off-topic result has no tool receipts, facts or citations; neither new status is saved.
- [ ] **Step 2:** Run them, see them fail, build it, see them pass.
- [ ] **Step 3:** Component tests and `scope.spec.ts`. #288 asks for the reply in a journey. That cannot be done as written: the journeys run with the AI off, and rule 8 allows no prepared answer there. So the API test covers the server, and the journey (with YP17 KRI) checks that an off-topic question shows the four buttons with the AI off. An e2e test with a prepared reply checks the new cards on phone and desktop, in light and dark, with an access check and a picture.
- [ ] **Step 4:** Write `routing-scope.json` before any paid run: 35 off-topic questions (15 of them nearly about cars), 10 greetings, and 15 vague, misspelled or mixed car questions that must reach a specialist. Do not change a label after a run.
- [ ] **Step 5 (paid, after the owner's yes):** `PaidEvals` uses `MeteredChatClient` with a limit of 15p for each run. `SpecialistChooser` hides every error, so a wrapper around the AI client counts them. A limit, a timeout or an error from the service makes the run "not valid", and is not scored as a wrong answer. Change the instructions only with `routing.json` and `routing-scope.json`, for at most two runs of 125 questions. Then run all 225 once with the final words. The pass marks are for that last run. The cost table counts 225 for each run, so it is a little too high. Pass marks: 98 of 100 unseen (100 before), 60 of 65 others, 32 of 35 off-topic, 9 of 10 greetings, 15 of 15 car questions not refused. Below a mark, stop and tell the owner.
- [ ] **Step 6:** `make check`, `make e2e-journeys`, pictures, then commit `feat: the chat answers only questions about used cars (#288)`.

### Task 4: "Was this helpful?" (#281)

**Where it shows:** under each finished answer from the assistant, also when it found no source. Not under errors, topic buttons, off-topic replies or greetings. The cards that code fills (recalls, similar cars, report card) are not part of this issue.

**What a person sees:** "Was this helpful?" with "Yes" and "No", each with an icon. "Yes" saves, and the row becomes "Thank you." "No" saves at once, then offers four reasons to pick, which are optional: "It did not answer my question", "Something looks wrong", "It was hard to understand", "Something is missing". A press on a reason saves it with the same rating, and the reason stays marked. More than one can be picked. There is no box for free text, because people can type private details in it.

**Files:**
- Create: `backend/src/Kerbscope.Core/Interfaces/IAnswerRatingStore.cs`, `backend/src/Kerbscope.Infrastructure/Persistence/PostgresAnswerRatingStore.cs`, `InMemoryAnswerRatingStore.cs`, `backend/src/Kerbscope.Api/AnswerRatings.cs`, `frontend/src/components/chat/HelpfulRow.tsx`, `frontend/src/lib/assistant/ratings.ts`, `tools/ratings.cs`
- Modify: `AgentHarnessContract.cs` and `KerbscopeAgentHarness.cs` (`AgentRunResult` gains `IReadOnlyList<string> FactIds`, the ids that the answer shows), `Program.cs`, `ChatCards.tsx`, `frontend/src/app/privacy/page.tsx`, `frontend/src/app/info-pages.test.tsx` if it checks those words, `mk/dotnet.mk` (`make ratings`), `frontend/src/lib/api/schema.d.ts` (generated)
- Test: `backend/tests/Kerbscope.AcceptanceTests/AnswerRatingApiTests.cs`, `backend/tests/Kerbscope.UnitTests/AnswerRatingTests.cs`, `HelpfulRow.test.tsx`, `frontend/journeys/helpful.spec.ts`

**Interfaces:**
- `POST /v1/assistant/ratings` with `{ id, topic, factIds, isHelpful, reasons }`. `id` is a random GUID that the browser makes for this rating. It is in the body and never in the address, because a server log keeps each address with its exact time. The page sends the saves for one rating one at a time, so a late "No" cannot replace a reason. A second POST with the same id replaces the row, so pressing twice never counts twice.
- `reasons` holds only `NotAnswered`, `LooksWrong`, `HardToUnderstand`, `Missing`. `topic` must be a known specialist id and `factIds` known ids from `AnswerFacts.AllIds`, at most 12. Anything else gets 400.
- Table `answer_ratings`: `id`, `topic`, `fact_ids`, `is_helpful`, `reasons`, `rated_on`. `rated_on` is the UK day, not the time, because an exact time could be matched with a server log.
- The rating does not hold the run's id. A signed-in person's saved case has that id beside the question, so it would link the two. Joining ratings to Langfuse (#267) is a choice for batch 3.
- **What remains:** on a quiet day, the topic, the facts and the day can still match one signed-in person's saved question. So the privacy page says what we save, and never says that a rating cannot be linked to a person.

**Limits:** at most 2,000 new ratings in a UK day. A row for the day counts them, with `ON CONFLICT DO UPDATE ... WHERE count < 2000`, in one transaction with the insert. Requests lock that row first and then look for the id, so two at once cannot both be the last, and one rating never counts twice. A reason added to a saved rating does not count, and still works at the limit. After that the API answers 429 and the page says that the rating was not saved. One person can use up the day's ratings until each visitor has a limit, so #62 must be done before launch.

**How long:** 90 days, as a setting with that default. A background job deletes older rows when the server starts and once a day.

**When there is no database:** development and tests keep ratings in memory. A live server answers 503. The page then says "We could not save that. Your answer is still here."

- [ ] **Step 1:** API tests: a good rating is saved; the same id twice is one row; an unknown topic, fact or reason gets 400; a body with a question, an answer or a plate in any extra field gets 400 (`JsonUnmappedMemberHandling.Disallow`); the row and the log hold none of them; rating 2,001 gets 429, also from two stores at once; two first saves with one id count once; a reason still saves at the limit; the id is in no address, log or trace; a failing database gets 503; old rows go.
- [ ] **Step 2:** Run them, see them fail, build the API, see them pass. Run the PostgreSQL test locally with `KERBSCOPE_TEST_DATABASE`.
- [ ] **Step 3:** Component tests: buttons work with the keyboard; a screen reader hears "Thank you."; the focus moves to the reasons' heading after "No"; a reason pressed while "No" is still being saved is not lost; a failed save keeps the buttons so that the person can try again.
- [ ] **Step 4:** Build the row. Then the journey with YP17 KRI: ask a question, press a topic, press "No", pick a reason, and see that the API accepted both. The API tests read the store.
- [ ] **Step 5:** The privacy page says what is saved, that no question, answer or number plate is, and for how long. `make ratings` prints, for each topic, the number of ratings, the share of "Yes" and the count of each reason.
- [ ] **Step 6:** `make check`, `make e2e-journeys`, pictures, then commit `feat: ask if an answer helped (#281)`.

### Task 5: Haiku 5.5 for choosing the facts (#329)

**Checked in the documentation on 28 December 2026:** Haiku 5.5 costs $0.10 and $0.50 for a million tokens in and out, against $1 and $5 for Haiku 4.5. The same text makes about 30% more tokens. It takes no `temperature`. It thinks by default, that thinking is paid as output, and it counts towards `max_tokens` ([migration guide](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide), [prices](https://platform.claude.com/docs/en/about-claude/pricing)).

**Files:**
- Modify: `KerbscopeAgentHarness.cs` (`TrySelectFactsAsync`), `LlmOptions.cs`, `mk/dotnet.mk`
- Create: `backend/tests/Kerbscope.Evals/Data/facts.json`, `backend/tests/Kerbscope.Evals/PaidFactEvals.cs`, `backend/tests/Kerbscope.Evals/RecordingChatClient.cs` (keeps the AI's own ids, before code adds warnings), `docs/evals/2026-12-28-haiku-facts.md` (the result)
- Test: `FactAnswerHarnessTests.cs`, `AnthropicChatClientTests.cs`

**Interfaces:** `LlmOptions.FactOptionsFor(string model): ChatOptions`. For `claude-haiku-4-5*`: temperature 0.2 and 256 tokens out, as today. For `claude-haiku-5-5`: no temperature, effort "low" and 1,000 tokens out, as the topic choice has.

- [ ] **Step 1:** Unit tests for both sets of options, and for a reply that stops at `max_tokens`: the person gets every checked fact.
- [ ] **Step 2:** Write 60 questions over the made-up cars: 40 about history, 10 about quotes with quote lines, and 10 about rights with purchase details. Letters are left out, because the AI never chooses facts for a letter (decision 0005). Quotes and rights get fewer, because code always shows their main fact and the AI chooses only the sources. This differs from "all four topics" in #329, so say so there. Each has the fact ids that a good answer needs and the ids that do not belong. A second reviewer checks the labels before any model runs.
- [ ] **Step 3:** `make evals-facts-paid` sends each question to both models through the real harness, with the topic set, so no routing call is made. It records: needed facts missing (from the AI's own ids), facts that do not belong, safety warnings that the AI left out and code put back, broken replies, tokens, cost, and the middle and slowest times. Errors and timeouts are counted apart, and make the run "not valid".
- [ ] **Step 4 (paid, after the owner's yes):** one run.
- [ ] **Second run, agreed after the first:** Haiku 5.5 failed three of the five checks, and the owner chose "Improve and retest now". One more run with a limit of 45p and the same five checks. Haiku 5.5 gets new instructions, and Haiku 4.5 keeps exactly today's request. The run uses 60 new questions (`facts-second.json`), because the first 60 shaped the instructions.
- [ ] **Step 5:** Write the table for each topic. #329 says that the owner decides from the result. The owner approved this rule before the run: switch when, against Haiku 4.5, no topic misses more needed facts, no more safety warnings are left out, no more replies are broken, the middle time is at most 1 second longer, and no more facts are picked that do not belong to the question. If one fails, stop and ask. A switch changes the default model, the cost figures in the documents and the decision register, in the same pull request.
- [ ] **Step 6:** `make check`, then commit `feat: choose facts with Haiku 5.5 (#329)`, or `test: compare two models for choosing facts (#329)` when the default stays.

## The most that the paid tests can cost

Measured on 28 December 2026 from the real text for the 8 made-up cars, with no AI call. One token for each byte of text, 1,000 more for what the service adds, and the longest reply allowed (256 tokens for Haiku 4.5, 1,000 for Haiku 5.5). $1.3158 is £1, as in `LlmOptions`.

| Run | Calls | Most tokens in, one call | Most for one call | Most for the run | Limit in code |
|---|---|---|---|---|---|
| Facts, Haiku 4.5 | 60 | 4,243 | 0.42p | 25p | 45p for both models |
| Facts, Haiku 5.5 | 60 | 4,243 | 0.07p | 4p | in the 45p |
| Topic choice, 3 runs | 225 each | 2,820 | 0.06p | 13.4p each | 15p each |
| **Together** | **795** | | | **about 70p** | **90p, or £1.08 with 20% VAT** |

No run can reach its limit before it ends. The number of runs is a rule here and not a limit in code. The website's £1 a day is separate. The last estimate for one topic choice run was about 1p, so the real cost should be much lower.

## Choices made here, which the owner can change

- No box for free text after "No". #281 leaves that to the owner.
- No rating row under the cards that code fills. #281 says "each answer", so this is narrower.
- At most 2,000 ratings a day, for everybody together.
- The pass marks in Task 3, and #329 last.

## Self-review

- Every acceptance criterion in the six issues has a task. Four are met in another way, as the tasks say: the off-topic reply in a journey (#288), all four topics (#329), the day in place of the time (#281), and a rule for switching that the owner approved before the run (#329).
- `RoutingChoice`, `FactIds` and `FactOptionsFor` have one name each in this plan.
- The cause of #320 is known in Chromium. The cause of #319 is still a guess.
- A fresh review on 28 December 2026 found 7 serious points. All are fixed in this version.
