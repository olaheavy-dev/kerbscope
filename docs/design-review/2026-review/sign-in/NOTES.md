# Sign in, Saving & My Cars Mock-ups (#211)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (3-Car Comparison Grid + Illustrated Passwordless Sign-in with `signin-hero.webp` and `my-cars-empty.webp`)** on 25 December 2026
**Issue:** [#211](https://github.com/olaheavy-dev/kerbscope/issues/211) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) (all 7 pages/states interactive) and [direction-b.html](direction-b.html)
**Colour, 29 December 2026 ([#420](https://github.com/olaheavy-dev/kerbscope/issues/420)):** Direction A, its two illustrations and its pictures are now royal blue. The layout did not change. The cars in the pictures stay green until [#248](https://github.com/olaheavy-dev/kerbscope/issues/248) merges. `direction-b.html` and its pictures are history and keep the old green: do not build from them.
**Words, 29 December 2026 ([#420](https://github.com/olaheavy-dev/kerbscope/issues/420)):** the verdicts on the cards are the ones of #392 (`frontend/src/lib/vehicles/buyerAnswer.ts`). My cars says how long things stay: a saved car until the person deletes it ([register](../../../decisions/README.md), #168), and the answers from DVLA and DVSA for up to 24 hours in the server's memory (the privacy page).
**Where it opens and what it keeps, 30 December 2026 ([#560](https://github.com/olaheavy-dev/kerbscope/issues/560)):** My cars opens in a large window over the chat, and not on a page of its own. Sign in stays a page. A saved car keeps our short result and not its MOT findings, so the words of the empty page change: the owner chose "A: No saved cars yet (Recommended)" on 31 December 2026 ([#586](https://github.com/olaheavy-dev/kerbscope/issues/586)). The plan is [here](../../../superpowers/plans/2026-12-30-accounts.md).
**Planned for later, not on the page:** MOT expiry reminders, only for people who ask for them, and the full checks that are left in a bundle (`#200`).

## Requirements met
- Checking a car, asking a question and checking a garage quote stay 100% free with no sign-in wall and no pop-ups.
- Single passwordless sign-in page (email magic link + Google button following Google Identity Branding Guidelines), returning the user straight to the car they pressed Save on.
- Covers all 7 views/states in `direction-a.html`: signed-out & signed-in header, Save button states, Sign in + email/expired/wrong-email/Google-cancelled states, My cars (3-car side-by-side comparison grid with last-checked dates, stale warnings and `Check again`, plus empty state), Saved car + saved conversations + irreversible removal warning, and Account & permanent delete.
- Uses only made-up plates (`YP17 KRI`, `LD21 VWI`, `MK15 CLI`) and `@example.com` emails.

## Direction A: Comparison Card Grid + Illustrated Sign-in *(Recommended)*
- Side-by-side 3-car comparison grid on desktop (`1440 px`) makes choosing between saved cars effortless, while the Sign-in and Empty states float the tactile miniature Kerbscope diorama cleanly with zero card clutter.
- **Cost to build:** Medium (requires auth provider package & email-sending cost approval in `#160`).

## Direction B: Compact Horizontal Ledger
- Clean single-column list of saved cars, faster to scan vertically for 10+ saved cars, less visual for comparing 2 or 3 shortlist cars side by side.
