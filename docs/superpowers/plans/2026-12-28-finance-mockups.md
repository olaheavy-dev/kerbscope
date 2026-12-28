# Finance check mock-ups (issue #351)

**Date:** 28 December 2026
**Branch:** `docs/finance-mockups`
**Issue:** [#351](https://github.com/olaheavy-dev/kerbscope/issues/351) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350))

## Goal

Give the owner two clear visual directions for the chat-first finance check so they can pick one before `#156`, `#157`, and `#158` are built. No app code changes in this branch.

## What we will build

All design files go in `docs/design-review/2026-review/finance/`:

1. `direction-a.html` (Side-by-Side Cost Ledger): a short finance card in the chat, plus a large window with the agreement form on the left (with inline plain-English explanations beside each term) and a sticky live total and 50% hand-back ledger on the right.
2. `direction-b.html` (Guided Step-by-Step Deal Breakdown): a short finance card in the chat, plus a single-column vertical window with the total cost banner at the top, a compact input grid in the middle, and a full-width traceable sum table and hand-back panel below.
3. Screenshots at `360`, `768`, and `1440 px` in light and dark mode for both directions (12 PNGs).
4. `NOTES.md`: rival check (Auto Trader, Carwow, and MoneyHelper, seen 28 December 2026), what a driver understands in five seconds, what is better than today, build cost, verification results, and a clear recommendation.

## States covered in both directions

1. Empty
2. Half filled
3. Full answer (with car price known)
4. Final balloon payment of £0
5. Car price not known (only total amount payable shown)
6. Figure that cannot be right (term of 0 months)
7. Point where half of the total amount payable is reached
8. Payment missed (arrears alongside the 50% rule)
9. Error with typed figures kept

## Checks

- Every figure is made up and adds up exactly.
- First thing seen is the total cost, then how much of it is above the car price.
- Every figure traces back to what the person typed, and optional extras stay apart.
- States clearly that it is not financial advice and never calls a deal good or bad.
- Hand-back section links to Consumer Credit Act 1974 sections 99 and 100 and names missed payments and damage beyond reasonable care as possible extra costs.
- Explains deposit contribution, balloon payment (guaranteed future value), and APR where they stand in one short sentence each with an example.
- Verified in a headless browser at `360`, `768`, and `1440 px` in light and dark mode for zero horizontal overflow, `>= 44 px` tap targets, and WCAG 2.2 AA contrast.
- `make check` before pushing.
