# First question plan (issue #59)

**Goal:** a question typed on the home page gets one answer, and never costs a second assistant run by accident.

**Written late:** the code was built before this plan. It records the behaviour that the tests check.

## Behaviour and tests

Page tests are in `frontend/src/app/page.test.tsx`. Browser tests are in `frontend/e2e/home-workspace.spec.ts`.

| Case | What happens | Test |
|---|---|---|
| Question with a plate | One run starts after the car check, and the answer sits under the question | "is sent once and answered above the checks"; "the first question from the home page gets one answer" |
| No question (empty) | Only the car check runs | "starts no assistant run when there is no question" |
| The run fails (error) | The page says so and offers "Try again" | "can be tried again after a failure" |
| Evidence is unavailable | The page offers "Try again", and waits while another car loads | "offers another try when the evidence was unavailable, and waits while another car loads" |
| The visitor leaves and comes back (edge) | The question is not asked again, and the page is not locked | "leaving for the case file and coming back never asks twice or locks the page" |
| Tool count | The page shows how many tools really ran | "counts only the tools that ran" |

## Decisions

- An interrupted answer is not asked again by itself. The visitor chooses, because each run can cost money.
- No new packages, and no backend change.

## Checks

`make check`, a fresh review, then `@codex review`.
