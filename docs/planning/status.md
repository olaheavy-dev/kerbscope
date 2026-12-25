# Status & Handover

**Last updated:** 2026-12-25
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `8287569`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing the specialist and which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes, each with "View in 3D" from PR #96, a realistic hatchback whose faulty part lights up from PR #104, and 15 specific UK models from PR #98) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`, `VehicleArchetypeClassifier`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #52 (PR #80, answers built from checked facts, which replaced PR #73), #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66), #57 with #77 (PR #88), #81 (PR #89), the small fixes #78, #79 and #82 (PR #90), the payment form #75 (PR #97), the YamlDotNet fix #71 (PR #83), 3D cars #3 (PR #96), and DVLA/DVSA errors #60 (PR #99) are merged, and so are the honest colours #58, #85 and #101 (PR #108), the first question #59 (PR #109) and the pins #94 (PR #110). Follow-up fixes from their review are merged too (PR #74).
- **Free evals:** `make evals` scores routing and search without an AI (#113, PR #115). A question that used to work and stops working fails the check.

## Open pull requests
- **AI routing:** PR #122, for issue #116. It fixes #72 and #86. Its plan is `docs/superpowers/plans/2026-12-25-ai-routing.md`. Scores: AI 100 of 100 unseen questions, backup word lists 55. The extra wait was 0.72 seconds in the middle and 1.11 at most, over 20 calls.
- **Dependabot:** #10, #11, #15 and #100 are waiting for review.

## Next, in order
The owner chose on 25 December 2026 to do the car page and the home page before the C# checks and the Safari tests.

1. #123: when the AI cannot choose a specialist, ask with four buttons. This replaces the routing word lists.
2. Parts 2 and 3 of #111, the car page. Part 1 merged in PR #112.
3. #125, plain words in the question box, with #87 (some labels still say "verified").
4. #124, the home page. Then compare both pages with the four rival sites again.
5. #117, checks for the C# backend: CodeQL is done (PR #119). .NET's own rules and ReSharper remain. #84 (indirect package vulnerabilities do not fail the check) goes with it.
6. #120, Safari tests for the home page and the car page.
7. Test the answers on Claude Haiku 5.5, which costs a tenth as much per token as the Haiku 4.5 they use now, though the same text makes about 30% more tokens.
8. The features in [product-direction.md](product-direction.md): garage quote check (#27), rights page and letters (#29), then comparing two cars. The recovery pages (#31) follow.

## Blockers
- PR #122 waits for a Codex review. Codex reached its usage limit on 25 December 2026, and code does not merge without it.

## Owner to-dos
- Choose where to host the public demo, once the misleading bugs are fixed (see [product-direction.md](product-direction.md)).
- Decide whether registration numbers may appear in case file URLs (#61).
