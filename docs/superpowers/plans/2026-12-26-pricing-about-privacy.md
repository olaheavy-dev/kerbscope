# Pricing, About and Privacy pages (issues #200, #199, #201)

**Goal:** a visitor can see what is free, how an answer is made, and what happens to their number plate.

The owner approved Direction A for each: [pricing](../../design-review/2026-review/pricing/NOTES.md), [about](../../design-review/2026-review/about/NOTES.md) and [privacy](../../design-review/2026-review/privacy/NOTES.md).

## What the owner decided

- **Pricing** is built with £9.99 for one car and £14.99 for three, but switched off. Nothing can be bought.
- **About and Privacy** are built but not linked, until the owner sends a few sentences, a name and a contact address.

## What changes

- **`/pricing`** says that Kerbscope is free, what you get and what we do not check. The version with prices is behind `PAID_CHECKS_ON` in `lib/pricing.ts`, which also holds the prices. It is a line of code, not a setting on the server, so nobody can turn it on by accident.
- **`/about`** says how an answer is made, where the facts come from and what we do not check.
- **`/privacy`** gives a one minute summary, then the details.
- Marked boxes show what is still to write. Search engines are asked to leave About and Privacy out.
- No page links to any of the three.

## Different from the mock-ups

- **Added to Privacy:** a car page's address has the number plate in it, so browser history shows it (#61). The AI also gets the facts we checked, not only the question, and we can miss a number plate that is not the checked car's. A letter's names and addresses stay in the browser.
- **Kept for 24 hours is now true.** Old answers were removed only when somebody checked another car. A timer now removes them each minute.
- **A box for complaints to us.** Since June 2026 a person can complain to the organisation first, and it must make that easy. The owner decides how.
- **Left out of Pricing:** the button to buy, and the screens before and after paying. There is no data supplier and no payment company yet, so they would be code that nobody can use (#233).
- **Words that we could not support:** "unlimited", "any UK car" (the demo has made-up cars), "top UK models", "every MOT fault on the car" (a tester's words do not always give a place).
- The Consumer Rights Act is a third source on About.

## Cases and tests

| Case | Test |
|---|---|
| Switched off: no price but £0. Switched on: both prices, marked as an example, nothing to press to buy | `info-pages.test.tsx` |
| Marked boxes, not in search engines, no links to the pages | the same file |
| "Your browser remembers only light or dark" and "We set no cookies" stay true | the same file reads all of the site's code |
| The privacy promises, in the real app: one stored setting, no cookies, and no name from a letter in any request | "privacy:" in `journeys/features.spec.ts` |
| Records are gone after 24 hours, also when nobody checks another car | `GovUkClientsTests.cs` |
| axe, page rules (CSP) and a picture, in light, dark and on a phone | `e2e/pages.spec.ts` |
| A small phone with large text, with every row open; the keyboard | `e2e/info-pages.spec.ts` |
| From the browser to the API | "the pricing, about and privacy pages" in `journeys/features.spec.ts` |

The version with prices is not in the browser tests, because it is switched off. It was built once by hand: axe, the page rules, and a small phone with large text all pass.

## Docs checked

- [What privacy information to give](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/the-right-to-be-informed/what-privacy-information-should-we-provide/), ICO. Name and contact, purpose, lawful reason, how long, rights and complaints are always needed. The marked boxes cover what we do not have yet.
- [Complaints about data](https://ico.org.uk/for-organisations/how-to-deal-with-data-protection-complaints/how-do-we-prepare-to-handle-data-protection-complaints/), ICO, and [section 103](https://www.legislation.gov.uk/ukpga/2025/18/section/103) of the Data (Use and Access) Act 2025
- [`TimeProvider.CreateTimer`](https://learn.microsoft.com/dotnet/api/system.timeprovider.createtimer), .NET
- [Remembering a choice in the browser](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/what-are-the-exceptions/), ICO. A theme needs clear information and an easy way out, so the page says how to remove it.
- [Online selling](https://www.gov.uk/online-and-distance-selling-for-businesses/online-selling), GOV.UK. A buyer must agree to lose the 14 days before the result is shown.
- [`robots` in metadata](https://nextjs.org/docs/app/api-reference/functions/generate-metadata), Next.js 16

## Checks

`make check`, a fresh review, then `@codex review`.
