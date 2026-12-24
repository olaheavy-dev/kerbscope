# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `14e339a`

## Where we are
- **Pages:** Page 1 (home and split workspace, with live Claude Haiku streaming) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68) and #56 (PR #66) are merged. Follow-up fixes from their review are merged too (PR #74).

## Open pull requests
- **AI answer check** (#52, PR #73): works, but review keeps finding new phrasings that get past it. A redesign is proposed in `docs/superpowers/plans/2026-12-24-checked-facts-answers.md`: the AI only chooses which checked facts to show. Waiting for the owner's decision.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #52: decide on the redesign, then finish PR #73.
2. #57: tyre, Section 75, ULEZ and mileage wording. Do it before or straight after #52, because the redesign shows our own sentences as written.
3. Follow-ups: #71 (package advisory), #72 (number plate letters), #75 (payment method assumed to be cash).
4. Page bugs #58 and #59, then provider errors (#60).
5. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Decide how checked answers appear: all at once, or sentence by sentence (needed for #52).
- Decide whether #52 ends with a few paid Haiku calls.
- Decide whether registration numbers may appear in case file URLs (#61).
