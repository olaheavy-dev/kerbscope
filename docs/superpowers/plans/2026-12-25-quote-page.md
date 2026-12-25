# Garage quote page plan (issue #142)

**Goal:** a driver types in the lines of a quote and sees whether the sums and the VAT add up.

**Shape:** `QuoteCheck` in `Kerbscope.Core` does every sum, `POST /v1/verifiers/quote-check` offers it, and `/quote` is the page. No AI, no number plate, nothing saved, no new packages.

## Behaviour and tests

| Case | What happens | Test |
|---|---|---|
| Lines, VAT and total agree | "The sums add up" | `VatAddedAtTheEnd_AddsUp` in `QuoteCheckTests.cs`; "says when the sums add up" in `quote.test.tsx` |
| The total does not match | The difference is the first thing shown, as more or less | `ATotalThatDoesNotMatch_ShowsTheDifference`; "leads with the difference" |
| The VAT line is wrong | The page says that the VAT is wrong, and by how much | `AWrongVatLine_IsFoundEvenWhenTheTotalMatches`; `AWrongVatLine_LeadsWhenItMakesTheTotalWrongToo`; "names a wrong VAT amount" |
| Prices that already include VAT | VAT is one sixth of the taxed lines | `PricesWithVat_AreNotTaxedAgain` |
| A garage that is not VAT registered | No VAT is added | `NoVat_AddsNothing`; "asks for no VAT when there is none" |
| An MOT fee, or another line with no VAT | That line is left out of the VAT | `ALineWithoutVat_IsLeftOut` |
| Garages round in different ways | A few pence is called rounding, not a mistake | `RoundingDifferences_AreNotMistakes`; `MoreThanRounding_IsAMistake`; `WhenVatIsShown_TheTotalMustAddUpToThePenny` |
| A discount | "Add a discount" adds a line that takes money off. The final total cannot be less than zero | `ADiscount_IsANegativeLine`; `ABigDiscountAfterVat_IsAllowed`; `BadInput_IsRefusedInPlainWords` |
| The lines alone make the total | The page asks about the VAT choice, and gives no question for the garage | "asks about the VAT choice" |
| Coming back to the page | The focus stays where it is | "does not move the focus again" |
| No total typed in | The page says what the total should be | `WithoutATotal_ItSaysWhatTheTotalShouldBe` |
| Add, change and remove lines | The old result goes when a figure changes | "adds, changes and removes lines" |
| Empty or wrong figures | Each field names its own problem, and the first one gets the focus | "says what is wrong with each field" |
| "£1,234.50" | Accepted as typed | `money.test.ts` |
| The service cannot be reached | A plain message, and the figures stay | "keeps the figures when the check fails" |
| Keyboard, phone, both themes | No sideways scroll, 44 px targets, axe passes | `/quote` in `pages.spec.ts`; `quote.spec.ts` in Chromium and Safari |

## Decisions

- Each line has a "no VAT" choice, because an MOT fee at an approved test centre can have none.
- The allowance for rounding is 1p, plus half a penny for each taxed line. VAT may be rounded for each line or for the total. When the quote shows a VAT figure within that, we use it, and the total must then add up to the penny.
- The page never says that a price is too high. We have no trusted source of repair prices.
- The current design rules are used. The mock-ups (#191) may change the look later.

## Docs checked

- [VAT rates](https://www.gov.uk/vat-rates): the standard rate is 20%.
- [VAT Notice 700](https://www.gov.uk/guidance/vat-guide-notice-700): paragraph 25.4 on MOT fees, and 17.5 on rounding.
- [Charging VAT](https://www.gov.uk/charge-reclaim-record-vat): "You must register for VAT to start charging VAT."
- [Check a UK VAT number](https://www.gov.uk/check-uk-vat-number): the page links to it.
- GOV.UK Design System, [text input](https://design-system.service.gov.uk/components/text-input/): accept a typed "£", and label each amount.
- WCAG 2.2, [error identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html): say in text which field is wrong and why.

## Checks

`make check`, a fresh review, then `@codex review`.
