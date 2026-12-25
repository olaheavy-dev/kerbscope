# Paying by card or finance (issue #149)

**Goal:** a person who paid by credit card or finance learns when the lender may be responsible too, and when it is not.

The rights page and the letter already use the right name on finance, and already gave the credit card price limits. This adds what was missing.

## What changes

The answer on the rights page has these new statements. No date, limit or calculation changes.

| How they paid                                  | New statement                                                                                                                       | Source                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Credit card                                    | It can apply even if only the deposit was paid by card                                                                              | Consumer Credit Act 1974, section 75; Financial Ombudsman Service |
| Credit card                                    | It is not for a card that must be paid off in full each time. It may not apply through another company, such as PayPal              | Section 75(3)(c); Citizens Advice                                 |
| Debit card, bank transfer, cash or a bank loan | The rule does not cover these. A debit card can have a chargeback. A loan that the dealer arranged may be covered, so get free help | Section 75; Financial Ombudsman Service                           |
| HP or PCP                                      | What the dealer said before the person signed usually counts as if the finance company said it                                      | Section 56(1) and (2)                                             |

The Ombudsman says that payment through another company does not always rule out a claim, so our words are "may not apply".

**Left out:** section 75A, for prices over £30,000. It has more conditions, and it needs a loan made for that one car.

## Cases and tests

| Case                                                                             | Test                                                                                      |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The exact words for each stage and payment                                       | The snapshots in `src/lib/rights/rights.test.ts`                                          |
| Each new statement has the right section first                                   | "paid by" in the same file                                                                |
| Every link goes to the law, the Ombudsman or Citizens Advice, with the law first | "links every statement to its source" in `src/app/rights/rights.test.tsx`                 |
| The whole journey                                                                | "your rights: a dealer sale moves through the time limits" in `journeys/features.spec.ts` |

## Docs checked, on 25 December 2026

- [Consumer Credit Act 1974, section 75](https://www.legislation.gov.uk/ukpga/1974/39/section/75), [section 75A](https://www.legislation.gov.uk/ukpga/1974/39/section/75A) and [section 56](https://www.legislation.gov.uk/ukpga/1974/39/section/56)
- [Goods and services bought with credit](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/goods-services-bought-credit), Financial Ombudsman Service, and its [page for businesses](https://www.financial-ombudsman.org.uk/businesses/complaints-deal/consumer-credit/goods-services-bought-credit)
- [Getting your money back if you paid by card or PayPal](https://www.citizensadvice.org.uk/consumer/somethings-gone-wrong-with-a-purchase/getting-your-money-back-if-you-paid-by-card-or-paypal/), Citizens Advice

## Checks

`make check`, a fresh review, then `@codex review`.
