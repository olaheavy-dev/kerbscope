# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `b1477fa`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66) and the YamlDotNet fix #71 (PR #83) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **Rule wording** (#57, #77): the pull request that carries this update. It covers the tyre passage, the Section 75 price limits, a lender sentence on the rights route, an unknown ULEZ state, and mileage labels that say only what was checked.
- **Payment method and cash price** (#75): the pull request that carries this update. The case file form no longer assumes cash, and a credit card buyer can enter the price.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #81: a number in an off-topic question matches a law section. Found when PR #68 was reviewed after its merge. Fixed together with #72 (number plate letters) on a local branch.
2. Follow-ups: #78 (old handover file), #79 (MOT receipt format), #82 (colour missing from answers), #84 (indirect package vulnerabilities do not fail the check).
3. Page bugs #58 and #59, then provider errors (#60).
4. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Decide whether registration numbers may appear in case file URLs (#61).
