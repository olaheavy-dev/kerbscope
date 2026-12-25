# Trust fixes plan (issues #52 to #57)

**Goal:** Kerbscope never shows a figure, date or legal claim that its own tools or sources don't support.

**Progress:** #54 (PR #67), #55 (PR #68) and #56 (PR #66) are merged, with follow-up fixes in PR #74. #53 with #70 (PR #76) and #52 (PR #80) are merged. #57, with #77, is built and waits for review.

**How:** six small pull requests, one per issue. The order below is the original one; #56 and #54 were built first. Each starts with a failing test. All tests use a stub AI, so there is no model cost. No new packages.

## Pull requests

1. **Private sale letters (#53).** Change `BuildGroundedDraftLetter` in `KerbscopeAgentHarness.cs`. A private sale gets no dealer letter, and no letter prints an internal tier name. Test every tier.
2. **30 day window (#54).** Pass today's date into `VerifyCraEligibility` through `TimeProvider` (.NET's replaceable clock, so tests can set the date). Update the API, the MCP tool and the letter. The six month presumption still uses the fault date.
   - After day 30, say the window has ended unless the buyer already rejected the car. Mention that a repair can pause the clock.
3. **Off topic questions (#55).** In `HybridRrfRanker.cs`, letter similarity alone no longer counts as a match; real words must match too. Write about 40 labelled questions, half off topic, and set the threshold from their results. Show each passage's own licence.
4. **Whole word routing (#56).** Change `ContainsAny` in `KerbscopeAgentRouter.cs` so "private" no longer matches "vat".
5. **Rule wording (#57).** Fix the tyre text, add the Section 75 price limits, add an "unknown" ULEZ state, and reword "Mileage verified" (with #77, the copied summary without MOT history). This touches the page too, so it needs before and after screenshots.
6. **AI answer check (#52).** The largest one, last because it relies on the others being right.
   - **Before the AI:** if a quote has no line items, or a rights question or letter request has no dates or seller type, ask for them and don't call the AI.
   - **The AI's part:** it only chooses which checked facts to show, and in what order. Code writes every sentence. This replaced a check on free AI text; see [the checked facts plan](2026-12-24-checked-facts-answers.md).
   - **If the choice fails:** show all the checked facts, with a reason code. Log AI failures without the plate or message.
   - Decision record [0005](../../decisions/0005-checked-facts-answers.md) records this.

## Checks for each pull request
- `make check`, a fresh review, then `@codex review`. Update `docs/planning/status.md` each time.

## Limits
- The AI cannot state a wrong fact, but a mistake in one of our own sentences is shown as written. Whether the AI picks the most useful facts is not checked; the evaluation suite in #8 covers that.
- Not included: page bugs (#58, #59), provider errors (#60), sign in (#62) and chat memory (#63).

## Decisions
1. **Private sale letter (decided 24 December 2026):** explain why dealer rights don't apply, with no letter. The owner chose this over a misrepresentation letter, which would need new legal sources first.
2. **Live typing effect (closed 24 December 2026):** the answer shows all at once. No AI text is shown at all (record 0005), so there is nothing to type out.
3. **Real AI test at the end of #52 (done 24 December 2026, all 5 worked):** the owner chose "Yes, up to 5 calls (Recommended)", with mock car data, to confirm the API accepts the schema.
