# Status & Handover

**Last updated:** 2026-12-24
**Repository:** https://github.com/olaheavy-dev/kerbside (public)
**Current `main`:** `ca40e99`

## Where we are
- **Pages:** Page 1 (home and split workspace, with Claude Haiku choosing which checked facts an answer shows) and Page 2 (vehicle case file, 6 car shapes) are built. Pages 3 to 5 have approved designs only.
- **Backend:** .NET 11 API with live DVLA and DVSA clients, deterministic checks (`JevVerifiers`), MCP tool servers, a router with 4 specialist agents, and case files saved in Postgres.
- **Reviews:** a full code review, a visual review and a comparison with the course repository were done in December. Their findings are issues #52 to #65.
- **Trust fixes:** the plan is `docs/superpowers/plans/2026-12-24-trust-fixes.md`. #53 with #70 (PR #76), #54 (PR #67), #55 (PR #68), #56 (PR #66) and #52 (PR #80, `docs/decisions/0005-checked-facts-answers.md`) are merged. Follow-up fixes from their review are merged too (PR #74). The old answer check, PR #73, is closed.

## Open pull requests
- **Rule wording** (#57 and #77, branch `fix/rule-wording`, the change that carries this update): tyre passage, Section 75 price limits and the lender sentence on the rights route, a third ULEZ state, and mileage wording that says what was checked. The page has no cash price field, so it cannot send a price yet: a credit card answer from the page says it depends on the price (#75 adds the payment fields). Not yet pushed; the owner reviews the sentences.
- **Dependabot:** #10, #11, #15 and #17 are waiting for review.

## Next, in order
1. #57 and #77: review and merge the rule wording pull request.
2. #71, the high severity advisory for the YamlDotNet package.
3. Follow-ups: #72 (number plate letters), #75 (payment method assumed to be cash, and the cash price field), #78 (old handover file), #79 (MOT receipt format). Colour is not a fact yet, so a question about it gets no answer.
4. Page bugs #58 and #59, then provider errors (#60).
5. Pages 3 to 5 (#27, #29, #31).

## Blockers
None.

## Owner to-dos
- Review the new and changed sentences in the rule wording pull request.
- Decide whether registration numbers may appear in case file URLs (#61).
