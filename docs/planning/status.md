# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `18ede91` (all checks green on 23 December)

## Where we are
- **Pages:** Page 1 (home and split workspace, with live Claude Haiku streaming) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #54 (PR #67) and #56 (PR #66) are merged. Follow-up fixes from their review are in #69.

## Open pull requests
- **#68** (off topic questions, #55): in review.
- **Follow-up fixes** (#69): the pull request that carries this update.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. Merge #68 and the #69 follow-up.
2. #53: private sales get an explanation and no letter, and letters get their own wording.
3. #57: tyre, Section 75, ULEZ and mileage wording.
4. #52: check AI answers against tool results before showing them.
5. Page bugs #58 and #59, then provider errors (#60).
6. The rights form assumes a dealer (#70).
7. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Decide how checked answers appear: all at once, or sentence by sentence (needed for #52).
- Decide whether #52 ends with a few paid Haiku calls.
- Decide whether registration numbers may appear in case file URLs (#61).
