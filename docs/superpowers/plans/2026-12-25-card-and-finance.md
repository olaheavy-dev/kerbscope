# Paying by card or finance (issue #149)

**Goal:** a person who paid by credit card or finance learns when the lender may be responsible too, and when it is not.

The rights page and the letter already use the right name on finance, and already gave the credit card price limits. This adds what was missing.

## What changes

The answer on the rights page, and in the chat, has these new statements. No date, limit or calculation changes.

| How they paid                                  | New statement                                                                                        | Source                                                            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Credit card                                    | It can apply even if only the deposit was paid by card                                               | Consumer Credit Act 1974, section 75; Financial Ombudsman Service |
| Credit card                                    | It is not for a charge card. A credit card that the person chooses to clear still counts             | Section 75(3)(c); Financial Ombudsman Service                     |
| Credit card                                    | Through another company, such as PayPal, the card company might say no, and the person can still ask | Section 75(1); Citizens Advice                                    |
| Credit card                                    | The card company may be responsible for what the dealer said, whatever the price                     | Section 56(1)(c) and (2)                                          |
| Credit card and debit card                     | Ask about a chargeback soon: usually about 120 days, and they do not have to try                     | Financial Ombudsman Service; Citizens Advice                      |
| Debit card, bank transfer, cash or a bank loan | The credit card rule does not cover these                                                            | Section 75; Financial Ombudsman Service                           |
| A loan that the dealer arranged                | The lender may be responsible too                                                                    | Section 75; Financial Ombudsman Service                           |
| HP or PCP                                      | What the dealer said before the person signed usually counts as if the finance company said it       | Section 56(1)(b) and (2)                                          |

- **The hint under "How did you pay?"** now says to choose HP or PCP first. A person with a card deposit and the rest on PCP must see the finance company's name, in the answer and in the letter.
- **The assistant's answer** for a price outside the limits names the two other routes too, so nobody stops there.

A fresh legal review found that the first version stopped at "this does not cover you". Each such statement now says what else to try.

**Left out:** section 75A, for prices over £30,000. It needs a loan made for that one car, which a normal credit card is not. We also do not say whether a card deposit on an HP deal is covered, because we found no clear source.

## Cases and tests

| Case                                                                                                | Test                                                                                      |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| The exact words for each stage and payment                                                          | The snapshots in `src/lib/rights/rights.test.ts`                                          |
| Each new statement has the right section first                                                      | "paid by" in the same file                                                                |
| Every link goes to the law, the Ombudsman or Citizens Advice, with the law first where there is one | "links every statement to its source" in `src/app/rights/rights.test.tsx`                 |
| The whole journey                                                                                   | "your rights: a dealer sale moves through the time limits" in `journeys/features.spec.ts` |

## Docs checked, on 25 December 2026

- [Consumer Credit Act 1974, section 75](https://www.legislation.gov.uk/ukpga/1974/39/section/75), [section 75A](https://www.legislation.gov.uk/ukpga/1974/39/section/75A) and [section 56](https://www.legislation.gov.uk/ukpga/1974/39/section/56)
- [Goods and services bought with credit](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/goods-services-bought-credit), Financial Ombudsman Service, and its [page for businesses](https://www.financial-ombudsman.org.uk/businesses/complaints-deal/consumer-credit/goods-services-bought-credit)
- [Getting your money back if you paid by card or PayPal](https://www.citizensadvice.org.uk/consumer/somethings-gone-wrong-with-a-purchase/getting-your-money-back-if-you-paid-by-card-or-paypal/), Citizens Advice

## Checks

`make check`, a fresh review, then `@codex review`.
