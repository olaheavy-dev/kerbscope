# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `14e339a`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows, once #52 merges) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68) and #56 (PR #66) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **AI answers** (#52, PR #73): the pull request still holds the check on free AI text. The redesign the owner chose on 24 December 2026 (the AI only chooses which checked facts to show, `docs/decisions/0005-checked-facts-answers.md`) is built on the local branch `feat/checked-facts` and waiting to go onto the pull request.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #52: put the redesign onto PR #73, update the issue and pull request text, then up to 5 paid Haiku calls to test it.
2. #57: tyre, Section 75, ULEZ and mileage wording. Do it before or straight after #52, because the redesign shows our own sentences as written.
3. Follow-ups: #71 (package advisory), #72 (number plate letters), #75 (payment method assumed to be cash).
4. Page bugs #58 and #59, then provider errors (#60).
5. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Review the answer sentences when PR #73 is updated.
- Decide whether registration numbers may appear in case file URLs (#61).
