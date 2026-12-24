# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `14e339a`
**Active branch:** `feat/best-selling-car-pictures` (issues #95 and #92)

## Where we are
- **Car pictures (#95 & #92):** All 7 missing 2025 UK best-selling car models (`ford-fiesta`, `volkswagen-golf`, `bmw-3-series`, `mini-cooper`, `volkswagen-polo`, `vauxhall-astra`, `nissan-qashqai`) are processed as transparent 800 px `.webp` cutouts and wired into `VEHICLE_MODEL_LIBRARY` with DVLA/DVSA variant matching and collision exclusions. All 14 existing car images have had their yellow front plates recoloured to white. Both home and car stages display an accessible illustration label.
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes + 15 specific UK models) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`, `VehicleArchetypeClassifier` with BMW 3 Series DVSA variant codes and `astravan`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68) and #56 (PR #66) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **Best-selling car pictures (#95, #92):** Ready on branch `feat/best-selling-car-pictures` after `make check` passes; needs commit, push, PR with visual review images, and `@codex review`.
- **AI answers from checked facts** (#52): replaces PR #73. Waiting for owner review/merge.
- **Old AI answer check** (#52, PR #73): close once the replacement merges.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. Commit and open PR for `feat/best-selling-car-pictures` (closes #95 and #92), including before/after screenshots and the new car pictures in the PR description.
2. #52: merge the checked facts pull request, then close PR #73.
3. #57: tyre, Section 75, ULEZ and mileage wording, and lender liability wording on the rights route.
4. Follow-ups: #71, #72, #75, #77, #78, #79.
5. Page bugs #58 and #59, then provider errors (#60), then Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Review the 7 new car pictures and 14 white-plate updates on `feat/best-selling-car-pictures` (and confirm image tool terms for the uploaded Nissan Qashqai image).
- Review the answer sentences in the #52 checked facts pull request and close PR #73 once merged.
- Decide whether registration numbers may appear in case file URLs (#61).
