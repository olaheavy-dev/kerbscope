# Sums, dates and rules (#600)

**31 December 2026.** I read the sources linked below on this date and wrote the [expected cases](../superpowers/plans/2026-12-31-check-sums.md) before inspecting the implementation and tests. The comparison used `0fa7640d` in Testing mode, the sample cars, no live records and no paid answers. Amounts are pounds. This is a check against the sources, not legal advice.

**Result.** No confirmed wrong calculation in these cases. The deposit check I expected is not a rule of the agreement. The API adds the supplied amounts even if the deposit exceeds the cash price. The four test gaps are [#609](https://github.com/olaheavy-dev/kerbscope/issues/609), [#610](https://github.com/olaheavy-dev/kerbscope/issues/610), [#611](https://github.com/olaheavy-dev/kerbscope/issues/611) and [#612](https://github.com/olaheavy-dev/kerbscope/issues/612). The existing wording review in #525 still matters. This report changes no product words.

## Sources and results

The names in the last column are test classes, methods or files. The cases below give the values behind each verdict.

| Feature | Rule and primary source, read 31 December 2026 | Kerbscope answer and verdict | Guard |
| --- | --- | --- | --- |
| Monthly payments, costs and APR | Compare the present value of the advance with payments and charges on their due dates. [FCA CONC App 1.2.6](https://handbook.fca.org.uk/handbook/concapp1), [Consumer Credit Act 1974 s20](https://www.legislation.gov.uk/ukpga/1974/39/section/20) | Correct totals for the supplied instalments. The form shows the entered rate. It does not infer a rate or payment. Compare the two separate results below. | FinanceCheckTests, ManyAgreements_AgreeWithASecondCalculation, FinanceCard.test.tsx |
| Early end | For the assumed regulated agreement, distinguish accrued amounts from the shortfall to half the total price. Include the purchase option. [ss99](https://www.legislation.gov.uk/ukpga/1974/39/section/99), [100](https://www.legislation.gov.uk/ukpga/1974/39/section/100) and [189](https://www.legislation.gov.uk/ukpga/1974/39/section/189) | Correct on the example below. No allowance assumed for damage or more favourable contract terms. | Example3_AndState9_MissedPayments, HalfAPenny_IsRoundedUp |
| Quote | Standard rate 20%. An approved centre's MOT test fee has no VAT. [VAT rates](https://www.gov.uk/vat-rates), [MOT costs](https://www.gov.uk/getting-an-mot/mot-test-fees) | Correct when the MOT line is marked as having no VAT. | QuoteCheckTests including ALineWithoutVat_IsLeftOut, PricesWithVat_AreNotTaxedAgain, #610 |
| Dealer | Assume a consumer, a qualifying fault, and delivery and transfer together. Reasonable quality depends on circumstances. The rejection clock starts the next day. The six month presumption counts delivery day and has exceptions. [Consumer Rights Act 2015 ss1](https://www.legislation.gov.uk/ukpga/2015/15/section/1), [2](https://www.legislation.gov.uk/ukpga/2015/15/section/2), [9](https://www.legislation.gov.uk/ukpga/2015/15/section/9), [19(14 and 15)](https://www.legislation.gov.uk/ukpga/2015/15/section/19), [22](https://www.legislation.gov.uk/ukpga/2015/15/section/22) | Dates match. The form asks when the fault was first noticed. That is evidence of when it appeared, not a requirement to notify the seller by that date. | JevVerifiersTests, CraEligibilityCountsThirtyDayWindowToTodayOnDaysZeroThirtyAndThirtyOne, CraEligibilitySixMonthsCountsPurchaseDayAsDayOne |
| Repair | Count the wait inclusively. If still faulty, take the later of the extended deadline and seven days after return. Allow reasonable repair time. A failed repair can open other remedies. A deduction for use can apply to cars. [ss22(6 to 8)](https://www.legislation.gov.uk/ukpga/2015/15/section/22), [23](https://www.legislation.gov.uk/ukpga/2015/15/section/23), [24](https://www.legislation.gov.uk/ukpga/2015/15/section/24) | Pause and minimum correctly described. No adjusted date is calculated. See #525 for the reasonable time qualification. | rights.test.ts snapshots, RightsTool.test.tsx, #525 |
| Private seller | Description still matters. The ordinary business quality duty is distinct. [Sale of Goods Act 1979 ss13](https://www.legislation.gov.uk/ukpga/1979/54/section/13) and [14](https://www.legislation.gov.uk/ukpga/1979/54/section/14) | Correctly excludes the dealer route. Existing private sale wording gap in #525. | CraEligibilityStrictlyExcludesPrivateSales, #525 |
| Credit card | A qualifying claim depends on the agreement, relationship and breach or misrepresentation. Test the item's cash price, not the card deposit. [CCA s75](https://www.legislation.gov.uk/ukpga/1974/39/section/75) | Correct price band. A price alone does not establish a claim. | CraEligibilityAppliesTheSection75CashPriceLimits |
| Linked credit and chargeback | [CCA s75A](https://www.legislation.gov.uk/ukpga/1974/39/section/75A) has separate linked credit and supplier conditions. [Financial Ombudsman, chargeback](https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/goods-services-bought-credit) describes a scheme with variable deadlines. | No 75A decision by design. Chargeback wording correctly treats about 120 days as usual, not guaranteed. | [Scope decision](../superpowers/plans/2026-12-25-card-and-finance.md), rights.test.ts |
| First MOT and expiry | Ordinary GB car, third registration anniversary. Use the actual certificate expiry. [GOV.UK, when to test](https://www.gov.uk/getting-an-mot/when-to-get-an-mot) | Correct retention of supplied dates. No prediction of the exact first date from a month. | FirstMotDateTests, MotValidUntil_GivesADateOnlyWhenTheRecordsDo, #611 for the expiry day with each source alone |
| Defects | A major or dangerous item fails. Minor items alone do not. [DVSA manual, defect categories](https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/introduction), [test result](https://www.gov.uk/getting-an-mot/after-the-test) | Sample results agree. Kerbscope reads the tester's result. | Sample_mot_records_never_pass_a_test_with_a_major_or_dangerous_item |
| ULEZ | Ordinary cars, petrol Euro 4 and diesel Euro 6 are the thresholds. Age alone is not definitive. [TfL, cars](https://tfl.gov.uk/modes/driving/ultra-low-emission-zone/cars) | Correct standard bands for the stated fuels. This cannot determine individual exemptions or the actual charge. | UlezHasThreeStates, AnEstimateSaysThatItIsOne, #612 for petrol Euro 4 |
| Mileage | [GOV.UK, MOT history](https://www.gov.uk/check-mot-history) supplies readings. A fall is our comparison, not a finding about its cause. | Correct on repeats, rises and falls. | ClockedEuro5DieselIsFlaggedForBothClockingAndUlez, AYearlyMileageNeedsReadingsAlmostAYearApart, #609 |

## Finance and quote examples

For the independent calculation take an advance A, monthly payment P, term n and final amount B. At annual rate r discount payment i by dividing it by (1 + r) raised to i/12. Add the discounted B at month n. Halve the interval from 0 to 1 repeatedly, moving the lower end up when the sum exceeds A. These examples assume equal months, the first instalment after one month and no other charges. An actual agreement can use different dates.

| Local finance input | Expected | Returned |
| --- | --- | --- |
| 1,500 cash, 300 down, 12 payments of 100, zero balloon | 1,500, zero cost and implied rate | 1,500, zero above cash |
| Same, 60 up front included with deposit and 12 at purchase | 1,572 | 1,572 |
| Same starting offer, 12 payments of 50 and 600 balloon, end fee 0 or 12 | 1,500 or 1,512 to own, 900 to return on these PCP terms | Both matched |
| 12 payments of 110 instead of 100 | 1,620, implied 19.53% on 1,200 advanced | 1,620. Rate is not an API output |
| Base agreement, 3 paid, 1 missed | 600 paid, 100 overdue, 50 still needed for half, 150 combined | All matched |
| Negative payment, missing balloon | Reject each | Both rejected. Explicit zero worked |
| Deposit 1,600 against 1,500 cash, 12 payments of 100 | I expected rejection. The field includes fees, so there is no established maximum tied to cash price | 2,800, arithmetically correct. No plausibility check |
| Payment count with 300 down and 100 monthly, no balloon | Reject −1, 0, 1.5, 1,201. For 1, 2, 12, 1,199, 1,200 expect 400, 500, 1,500, 120,200, 120,300 | All matched |
| Monthly amount with 300 down and 12 payments | Reject 0.001 and 100,000,000.01. At 0, 0.01, 99,999,999.99 and 100,000,000 expect 300, 300.12, 1,200,000,299.88 and 1,200,000,300 | All matched. Input caps are product rules |

At a hypothetical 12% annual rate the monthly amount on 1,200 over twelve equal months would be about 106.27 before any final adjustment. The tool requires the quoted payment. It does not solve that inverse problem.

Additional comparison of the [design examples](../design-review/2026-review/finance/NOTES.md) after the independent cases. The totals below matched both API calls. These are different cars, not a recommendation.

| Offer | Down, dealer, 48 monthly, balloon, end fee | Total, person pays, above cash | Half and payment reaching it | Independent APR |
| --- | --- | --- | --- | --- |
| PCP, 18,000 cash | 2,000, 500, 295, 6,500, 10 | 23,170, 22,670, 5,170. Return figure 16,660 | 11,585 at 31 | 11.91% on 15,500 |
| HP, 14,000 cash | 1,500, 0, 315, 0, 10 | 16,630, 16,630, 2,630 | 8,315 at 22 | 10.13% on 12,500 |

Moving the final amount alone to month 49 changes those rates to 11.79% and 10.13%. The example rates of 11.9% and 10.1% fit month 48 to one decimal place. No offer ranking is returned.

| Quote input | Expected VAT and total | Returned |
| --- | --- | --- |
| Repair 100 net | 20 and 120 | Match |
| Plus MOT 54.85 marked untaxed | 20 and 174.85 | Match |
| Same repair entered as 120 gross plus MOT | 20 and 174.85 | Match |
| MOT only, no VAT mode on a 100 repair, zero line in added mode | 0 and 54.85, 100 or 0 respectively | All matched |
| Single line of −1, 0.001 or 100,000.01 | Reject each | All rejected |
| Added mode at 99,999.99 and 100,000 | VAT 20,000 in both cases, totals 119,999.99 and 120,000 | Both matched |

## Rights and payment examples

The local check date and first notice date (the API field `faultReportedDate`) were 31 December 2026. The following dealer cases assume the date entered is when all the conditions in section 22(3) were met. The API returned both predicted last days and the indicated stage in every row.

| Supply | Last day of 30 | Last day of six months | Stage |
| --- | --- | --- | --- |
| 2 December 2026 | 1 January 2027 | 1 June 2027 | Short term |
| 1 December 2026 | 31 December 2026 | 31 May 2027 | Short term |
| 30 November 2026 | 30 December 2026 | 29 May 2027 | Repair or replacement |
| 30 June 2026 | 30 July 2026 | 29 December 2026 | Beyond six months |
| 1 July 2026 | 31 July 2026 | 31 December 2026 | Repair or replacement |
| 2 July 2026 | 1 August 2026 | 1 January 2027 | Repair or replacement |
| 31 January 2024 | 1 March 2024 | 30 July 2024 | Beyond six months |
| 29 February 2024 | 30 March 2024 | 28 August 2024 | Beyond six months |

- For 31 August 2023 and 2025, the sixth month has no 31st. The returned last days were 29 February 2024 and 28 February 2026. These match the calendar month interpretation in the tests. Section 19 does not give a worked example.
- A future supply on 1 January 2027 with the earlier fault date was rejected. Private sale on 1 December returned no dealer dates, as expected.
- Supply 1 December, repair requested 28 December and returned still faulty 30 December. Three days extend the ordinary deadline to 3 January 2027. Seven days after return gives 6 January, which is later. The rights text covers the pause and minimum. The form has no repair date inputs. No personalised extension was tested.
- Dealer on 1 December, credit card. The API excluded 99.99, 100 and 30,000.01, included 100.01, 29,999.99 and 30,000, and left an unknown price conditional. All matched.
- At 65,000 cash, linked credit of 60,259.99 or 60,260 can meet the section 75A amount conditions. 60,260.01 cannot for this car. At 30,000 cash or less that section does not apply. This still requires an eligible agreement, breach and one of the supplier conditions. The HP request returned no credit card route. There is no linked credit amount field and no 75A ruling. A debit card user is directed to ask about chargeback, not promised recovery.

## MOT, emissions and mileage examples

The local audit endpoint takes a sample plate, not arbitrary MOT data. I also called the same built core library directly for synthetic inputs. These are separate checks.

- The local sample set returned seven histories and two without tests. The two histories with failures included a major item in one and dangerous and major items in the other. Advisory-only passes remained passes. The minor-only rule comes from the manual. The tool consumes recorded results rather than issuing a pass.
- For an ordinary 31 January 2023 registration the supplied 31 January 2026 date was retained. With February 2024 as the registration month the verifier retained either 28 February or 1 March 2027 if supplied. It discarded 1 January 2030. The month alone cannot establish which date applies to a leap day car. The two samples without tests returned one missing date and one supplied date of 15 June 2027.
- For a valid record expiring 15 May 2026, on 14 and 15 May the verifier retained 15 May. On 16 May it returned no current date. All matched.
- Petrol Euro 3, 4 and 5 returned below standard, meets, meets. Diesel Euro 5, 6 and 7 gave the same sequence. These are standard comparisons. Of the nine local samples, six petrol cars, the Euro 6 diesel and the electric car met the standard. The Euro 5 diesel was below it.
- Two readings a year apart starting at 50,000. The only fall flagged was to 49,999. Repeating 50,000 or rising to 90,000 gave no fall. The last case showed 40,027 annualised miles, consistent with 40,000 × 365.25 ÷ 365 rounded to a whole mile. No readings gave no fall. In the sample set only the history falling from 82,400 to 58,900 was flagged. The warning states the readings, not a cause.
