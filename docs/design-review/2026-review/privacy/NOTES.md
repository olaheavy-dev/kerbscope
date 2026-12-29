# Privacy Page Mock-ups (#201)

**Date:** 25 December 2026
**Status:** Owner approved **Direction A (with bespoke `privacy-hero.webp` tactile illustration)** on 25 December 2026
**Colour:** this mock-up is history and keeps the green of its day. The site is royal blue ([0009](../../../decisions/0009-royal-blue-main-colour.md))
**Issue:** [#201](https://github.com/olaheavy-dev/kerbscope/issues/201) (under Epic [#198](https://github.com/olaheavy-dev/kerbscope/issues/198))
**Mock-ups:** [direction-a.html](direction-a.html) (interactive `full`, `summary`, and `long-open` states) and [direction-b.html](direction-b.html)

## Requirements met
- Short plain-English summary first (`In one minute`), then full details.
- States only facts from the code today (DVLA/DVSA 24h memory cache, Anthropic AI with plate removed first, theme-only browser storage, saved case files only for signed-in users and sign-in not open yet).
- Clearly marked placeholder slots for unsettled items (controller/contact, lawful basis, hosting `#166`, retention `#168`).
- Lists UK GDPR individual rights and links directly to `ico.org.uk/make-a-complaint/`.

## Direction A: 1-Minute Visual Data Flow + Layered ICO Disclosures *(Recommended)*
- **First 5 seconds:** Four icon-led cards explain exactly where a plate, a question, browser storage, and saved cars go, understood in under 60 seconds, with expandable `<details>` rows carrying concise metadata pills (`Cached up to 24h`, `Plate removed first`, `Theme only`) while keeping identity, rights, and ICO contact always open.
- **Cost to build:** Very low (static Next.js page).

## Direction B: Sticky Contents Sidebar + Open Legal Handbook
- Classic Citizens Advice / GOV.UK-style 2-column open notice with sticky jump links on desktop.
