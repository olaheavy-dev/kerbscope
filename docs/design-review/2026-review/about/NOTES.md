# About Page Mock-ups (#199)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (Elevated Full-Bleed Editorial, GitHub link removed per owner request)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#199](https://github.com/olaheavy-dev/kerbscope/issues/199) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) and [direction-b.html](direction-b.html)

## Requirements met
- Explains why Kerbscope exists and how every answer is made (official records first -> fixed code checks -> AI only to choose topic and checked facts).
- Names and links to DVLA Vehicle Enquiry Service, DVSA MOT History API (with Open Government Licence v3.0 attribution and zero government logos), and the public GitHub repository.
- States clearly what is not checked (finance, theft, write-offs, repair-price judgements).
- Leaves a clearly marked `[Owner to write before launch]` placeholder for the maker's own words.
- Zero invented team, customer counts, reviews, or awards.

## Direction A: Editorial Handbook + Proof Ledger *(Recommended)*
- **First 5 seconds:** Scannable 3-step visual strip (`Official records first`, `Fixed code checks next`, `AI only for routing and clarity`) paired with a 2-column `Sources` vs `What we do not check` split and a clear maker placeholder card.
- **Better than rivals:** Most car checkers bury their About page in SEO copy or boast unverifiable review counts; Kerbscope explains its deterministic verification pipeline plainly and links straight to the public code.
- **Cost to build:** Very low (static Next.js page, zero API calls).

## Direction B: Single-Column Transparency Letter
- **First 5 seconds:** Calm, publication-style `820 px` single-column essay with a clean 4-row horizontal ledger.
- **Trade-off vs Direction A:** Very readable on phones, slightly more text-heavy on `1440 px` desktop compared to Direction A's 3-column visual rhythm.
- **Cost to build:** Very low.

## Recommendation
**Choose Direction A (`Editorial Handbook + Proof Ledger`)** for faster 5-second scanning on desktop while stacking into the same calm single-column flow on tablet and mobile.
