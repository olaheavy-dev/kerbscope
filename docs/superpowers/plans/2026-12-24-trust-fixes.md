# Trust fixes plan (issues #52 to #57)

**Goal:** Kerbside never shows a figure, date or legal claim that its own tools or sources don't support.

**Progress:** #54 (PR #67) and #56 (PR #66) are merged, with follow-up fixes in #69. #55 is in review (PR #68). #53 is built and in review. #57 and #52 are still to do.

**How:** six small pull requests, one per issue. The order below is the original one; #56 and #54 were built first. Each starts with a failing test. All tests use a stub AI, so there is no model cost. No new packages.

## Pull requests

1. **Private sale letters (#53).** Change `BuildGroundedDraftLetter` in `KerbsideAgentHarness.cs`. A private sale gets no dealer letter, and no letter prints an internal tier name. Test every tier.
2. **30 day window (#54).** Pass today's date into `VerifyCraEligibility` through `TimeProvider` (.NET's replaceable clock, so tests can set the date). Update the API, the MCP tool and the letter. The six month presumption still uses the fault date.
   - After day 30, say the window has ended unless the buyer already rejected the car. Mention that a repair can pause the clock.
3. **Off topic questions (#55).** In `HybridRrfRanker.cs`, letter similarity alone no longer counts as a match; real words must match too. Write about 40 labelled questions, half off topic, and set the threshold from their results. Show each passage's own licence.
4. **Whole word routing (#56).** Change `ContainsAny` in `KerbsideAgentRouter.cs` so "private" no longer matches "vat".
5. **Rule wording (#57).** Fix the tyre text, add the Section 75 price limits, add an "unknown" ULEZ state, and reword "Mileage verified". This touches the page too, so it needs before and after screenshots.
6. **AI answer check (#52).** The largest one, last because it relies on the others being right.
   - **Before the AI:** if a quote has no line items, or a rights question has no dates or seller type, ask for them and don't call the AI.
   - **After the AI:** hold the full text. Check every amount, date, mileage, percentage and statute section against tool results and retrieved passages.
   - **If it fails:** show the summary built from tool results, with a reason code. Log AI failures without the plate or message.
   - Add decision record 0005 for this rule.

## Checks for each pull request
- `make check`, a fresh review, then `@codex review`. Update `docs/planning/status.md` each time.
- The first pull request also commits this plan to `docs/superpowers/plans/`.

## Limits
- The check catches unsupported figures and sections, not every misleading sentence. The evaluation suite in #8 covers that.
- Not included: page bugs (#58, #59), provider errors (#60), sign in (#62) and chat memory (#63).

## Decisions
1. **Private sale letter (decided 24 December 2026):** explain why dealer rights don't apply, with no letter. The owner chose this over a misrepresentation letter, which would need new legal sources first.
2. **Live typing effect (open):** show the answer all at once after the check (recommended: nothing unchecked appears, but there is a short wait with progress steps). Or check and show one sentence at a time, which is faster to read but harder to get right.
3. **Real AI test at the end of #52 (open):** a few paid Haiku calls to confirm it works outside the stub (recommended, but only with the owner's yes). Or stub tests only.
