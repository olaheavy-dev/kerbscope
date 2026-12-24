# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `14e339a`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68) and #56 (PR #66) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **AI answers from checked facts** (#52, the pull request that carries this update): it replaces PR #73. The AI now only chooses which checked facts to show, and code writes every sentence (`docs/decisions/0005-checked-facts-answers.md`). All 5 approved real Haiku calls worked on mock car data. Waiting for the owner to check the sentences and approve the merge.
- **Old AI answer check** (#52, PR #73): replaced by the pull request above. Close it once that one merges. It was still getting commits from another session on 24 December.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #52: merge the checked facts pull request, then close PR #73.
2. #57: tyre, Section 75, ULEZ and mileage wording, and the lender liability wording on the rights route. Do it before or straight after #52, because answers show our own sentences as written.
3. Follow-ups: #71 (package advisory), #72 (number plate letters), #75 (payment method assumed to be cash), #77 (copied summary without MOT history), #78 (old handover file), #79 (MOT receipt format). Colour is not a fact yet, so a question about it gets no answer.
4. Page bugs #58 and #59, then provider errors (#60).
5. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Review the answer sentences in the checked facts pull request.
- Stop the other work on PR #73, and say when to close it.
- Decide whether registration numbers may appear in case file URLs (#61).
