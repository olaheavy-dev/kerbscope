# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `a0b122e`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88), #81 (PR #89), the small fixes #78, #79 and #82 (PR #90), the payment form #75 (PR #97) and the YamlDotNet fix #71 (PR #83) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **DVLA and DVSA errors** (#60): the pull request that carries this update. A bad plate gives a clear message, an outage asks people to try again, and the car still shows when only DVSA fails.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #72 (number plate letters): three versions failed review because each lost real letter requests. The findings and options are on the issue, and the owner decides. Also #84 (indirect package vulnerabilities do not fail the check), #86 and #87.
2. Page bugs #58, #59 and #85. They change the same pages as the new car pictures (#95), so they come after those.
3. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Choose what to do about #72.
- Decide whether registration numbers may appear in case file URLs (#61).
