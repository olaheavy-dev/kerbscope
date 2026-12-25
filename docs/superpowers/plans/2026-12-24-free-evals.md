# Free evals plan (issue #113)

**Changed by #123 on 25 December 2026:** `make evals` now scores search only. The routing questions score the AI in `make evals-paid`, because the word lists are deleted. The routing parts below describe the first version.

**Goal:** a score for how well questions reach the right specialist, and how well search finds the right passage. No AI calls.

**An eval** is a test that gives a score over many questions, not one pass or fail.

## Parts

| File | What it does |
|---|---|
| `backend/tests/Kerbscope.Evals/Data/routing.json` | 65 questions, each with the specialist that should answer |
| `backend/tests/Kerbscope.Evals/Data/search.json` | 41 questions, each with the passage that should be in the top two. 19 came from `RagPipelineTests` |
| `ExpectedAnswerEvaluator.cs` | Marks each answer right or wrong by comparing text |
| `EvalSet.cs` | Asks the questions and saves the results for the report |
| `FreeEvals.cs` | Runs both sets and holds the lists of known mistakes |

`make evals` prints both scores and writes `.artifacts/evals/report.html`. It keeps earlier runs in that folder, so the report can compare them. `make check` and the backend workflow run the same tests.

The scoring uses no network. The first `make evals` downloads the packages and the report tool from NuGet. The report tool sends usage data to Microsoft by default, so `make evals` turns that off with `DOTNET_AIEVAL_TELEMETRY_OPTOUT`.

## Rules

- A new mistake fails the check.
- A mistake that is fixed but still listed also fails it, so the lists stay true and a fix is protected.
- Questions are written as drivers ask them, not from the router's keyword list.
- Do not reword a question to make it pass. Add new questions when a real one goes wrong.

## First scores, 24 December 2026

| Set | Right |
|---|---|
| Routing | 36 of 65 |
| Search | 30 of 41: all 19 older questions, and 11 of the 22 new ones |

The questions were written by us, so the scores compare one version with the next. They do not say how often real drivers get a wrong answer. Routing is scored on the message alone, without the details the page can add, such as purchase dates or quote lines.

## Cases and tests

| Case | Test |
|---|---|
| Each question reaches the right specialist | `Routing_SendsEachQuestionToTheRightSpecialist` |
| Each question finds its passage | `Search_FindsTheRightPassageInTheTopTwo` |
| No repeated ids or questions, every expected answer exists, and every specialist and passage is covered | `Questions_HaveTheirOwnIdsAndRealAnswers` |

## Later

- Fix #86 and #72, using the score to choose the approach.
- The paid evals of the real AI, after the owner approves the price.
