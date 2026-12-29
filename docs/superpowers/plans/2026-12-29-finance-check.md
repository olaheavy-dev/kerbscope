# The finance check (#155: #156, #157, #158)

> **For any coding agent:** follow `AGENTS.md`: tests first, a fresh review, then the pull request.

**Goal:** a driver types the figures of a car finance agreement (PCP or hire purchase) and sees the full cost, and when they can hand the car back.

**Build from:** the approved [design](../../design-review/2026-review/finance/NOTES.md) and its [page](../../design-review/2026-review/finance/direction-a.html). The owner approved the layout ("Yes, both (Recommended)") and the words ("Approve as they are") on 29 December 2026. A changed word needs a new answer.

## Rules for both pieces

- The server's checker works out every figure, in whole pence. The page and the AI only show them.
- No AI call, no new package, no number plate needed. The typed figures are not saved, logged or traced.
- It says that it is not financial advice.

## Piece 1: the calculation and the API (#156, #157)

1. `JevVerifiers.VerifyPcpDeal` takes the deposit, the dealer contribution, the monthly payment, the number of payments, the balloon payment, the fee at the end, and, only when they are known, the cash price, the printed total, and the payments made and missed. It returns the figures in the table "What the page works out", with each sum in parts, so that the page can trace it.
2. `VerifyPcpDeal` in `car-verifier-mcp` has the same inputs.
3. `POST /api/v1/finance/check` calls it. A wrong figure gives a 400 that names the field. It follows the body and visitor limits of the other calls, and its types are in the OpenAPI file.
4. Tests: the four worked examples and states 5 to 10 of the design to the penny, each limit from both sides, and a generated test of many made-up agreements against a second calculation written in the test.

## Piece 2: the card and the window (#156, #157, #158)

1. In the chat: the short card, with "View details" and "Change the figures". The words for a finance question open it.
2. In the large window: the form and the answer, with every state of the design. The page reads the typed text before it calls, because text that is not a number gets a plain 400 that names no field. The finance words are explained behind the (i) buttons.
3. Tests: each state at 360 to 1920 px in light and dark, and `frontend/journeys/finance.spec.ts`, which types worked example 1 and reads £23,170 from the real API.
