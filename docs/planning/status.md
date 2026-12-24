# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `dc8fd6c`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes and 15 specific UK models) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`, `VehicleArchetypeClassifier`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88), #81 (PR #89), the small fixes #78, #79 and #82 (PR #90), the payment form #75 (PR #97) and the YamlDotNet fix #71 (PR #83) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **Car pictures** (#95, with the plates in #92): PR #98 on `feat/best-selling-car-pictures` adds all 7 missing 2025 best sellers, recolours yellow front plates to white on all 14 existing images, updates DVLA/DVSA model matching, and labels every car picture as an illustration.
- **Product direction** (PR #91): documents only.
- **3D cars** (#3): PR #96, all six shapes. Goes in after PR #91.
- **DVLA and DVSA errors** (#60): built and in review, goes up next.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. Merge the branches above.
2. #72 (number plate letters): three versions failed review because each lost real letter requests. The findings and options are on the issue, and the owner decides. Also #84 (indirect package vulnerabilities do not fail the check), #86 and #87.
3. Page bugs #58, #59 and #85, after the car pictures because they change the same pages.
4. The features in [product-direction.md](product-direction.md): "Should I buy it?", a tappable 3D car, garage quote photos (#27) and comparing two cars. Then the rights page (#29) and the recovery pages (#31).

## Blockers
None.

## Owner to-dos
- Choose where to host the public demo, once the misleading bugs are fixed (see [product-direction.md](product-direction.md)).
- Choose what to do about #72.
- Decide whether registration numbers may appear in case file URLs (#61).
