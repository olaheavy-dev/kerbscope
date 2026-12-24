# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `75c298e`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88) and the YamlDotNet fix #71 (PR #83) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **Search numbers** (#81): the pull request that carries this update. A number counts as a law section only when the question uses it as one.
- **Payment method and cash price** (#75), and **small fixes** (#78 old handover file, #79 MOT receipt format, #82 colour in answers): built on local branches, waiting for their turn because all three edit this file.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. Merge the branches above.
2. #72 (number plate letters): three versions failed review because each lost real letter requests. The findings and options are on the issue, and the owner decides. Also #84 (indirect package vulnerabilities do not fail the check), #85, #86 and #87.
3. Page bugs #58 and #59, then provider errors (#60).
4. The features in [product-direction.md](product-direction.md): "Should I buy it?", a tappable 3D car, garage quote photos (#27) and comparing two cars. Then the rights page (#29) and the recovery pages (#31).

## Blockers
None.

## Owner to-dos
- Approve or refuse the three 3D packages for a hatchback prototype (see [product-direction.md](product-direction.md)).
- Choose what to do about #72.
- Decide whether registration numbers may appear in case file URLs (#61).
