# Finance Check Mock-ups (#351)

**Date:** 28 December 2026
**Status:** The layout is **Direction A (`Side-by-Side Cost Ledger`)**, confirmed by the owner on 29 December 2026. The owner approved the legal and money words on the same day
**Corrected:** 29 December 2026 ([#420](https://github.com/olaheavy-dev/kerbscope/issues/420))
**Issue:** [#351](https://github.com/olaheavy-dev/kerbscope/issues/351) (under Epic [#350](https://github.com/olaheavy-dev/kerbscope/issues/350))
**Build from:** [direction-a.html](direction-a.html). [direction-b.html](direction-b.html) and its pictures are history. They were not chosen, and they keep the old green, the old figures and the old facts. Do not build from them.

## Rivals checked (28 December 2026)

1. **Auto Trader finance calculator (`autotrader.co.uk`):** Focuses on monthly payment sliders tied to a specific advert. Total amount payable and total charge for credit sit in small print below the monthly figure, and there is no voluntary termination (50% hand-back) calculator.
2. **Carwow PCP calculator (`carwow.co.uk`):** Built around configuring a new car deal and requesting dealer quotes. Works well for comparing offers on one car, but does not let a driver check an independent used-car quote without a listing and does not calculate the Consumer Credit Act 1974 halfway hand-back month.
3. **MoneyHelper PCP and voluntary termination guides (`moneyhelper.org.uk`):** Impartial UK government-backed guidance explaining Guaranteed Future Value, APR, and the 50% voluntary termination rule clearly in prose, but with no interactive chat-first ledger that traces a driver's own typed figures line by line.

## What the page works out

The server's checker works out every figure, in whole pence. The page and the AI only show them. The mock-up has its own small calculation, so that the states work.

| Figure | How |
| --- | --- |
| Total amount payable | Deposit + dealer contribution + monthly payments + final balloon payment + fee at the end |
| Above the cash price | Total minus the cash price. Shown only when the person types the cash price |
| Halfway point | Half of the total price. It counts the deposit, the dealer contribution, the balloon payment and the fee at the end, because [section 189](https://www.legislation.gov.uk/ukpga/1974/39/section/189) counts sums "credited or to be credited" and "any sum payable on the exercise of an option to purchase" |
| What the person may owe if they end early | Missed payments + the rest up to half ([section 100](https://www.legislation.gov.uk/ukpga/1974/39/section/100)) |
| Total if the car goes back at the end of a PCP | Total without the balloon payment and the fee at the end |

- **The printed total:** the person can type the "Total amount payable" from the agreement. When it is the same as our sum, the page says so in green. When it differs, the page says by how much, in amber, and gives half of the printed total too.
- **When the answer changes:** only when the person presses "Check these figures". Until then a note says that a figure changed.
- **Charges for late or missed payments** stay out of the total. Section 189 leaves out "any sum payable as a penalty or as compensation or damages for a breach of the agreement".
- **Fees:** the field is only for a fee at the end. It counts in the total, and never as paid. A fee paid at the start goes into the deposit, so it counts as paid from the first day.
- **Losing the right to end:** the page always says that the right is lost if the finance company ends the agreement first. In the missed payments state it stands next to the figure.
- **A smaller amount:** next to what the person may owe, the page says "Your agreement may set a smaller amount." [Section 100(1)](https://www.legislation.gov.uk/ukpga/1974/39/section/100) allows it. The page does not say it when nothing is left to end.
- **Nothing left to end:** when every monthly payment is made or was due, and there is no balloon payment, the page does not show "If you end it now". This is also so when only the fee at the end is left. See `?state=all-paid`.
- **Optional extras** stay out of the total.
- **Dealer contribution:** it counts when the agreement shows it as part of the deposit. The page says which part of the total comes from the person and which from the dealer. The first version left it out of the total, which made the total and the halfway point too low.

## States

1. **Empty:** the form, and a short text about what the answer will show.
2. **Half filled:** names the figures that are still needed.
3. **Waiting:** while the server works out the answer.
4. **PCP answer:** see example 1.
5. **Hire purchase:** see example 2. No balloon payment, and no part about handing the car back.
6. **No car price:** the total, without the line about the cash price.
7. **Totals differ:** no fee typed. Our sum is £23,160, the agreement says £23,420, so £260 differs. Half of the printed total is £11,710.
8. **Halfway reached:** 31 payments made, £11,645 paid.
9. **Missed payments:** see example 3.
10. **Wrong figures:** the message stands next to the field, and there is no answer. The address `?state=too-many-payments` shows the message for more payments than the agreement has.
11. **Error:** the check did not work. Every typed figure stays.

## Worked examples (made up)

1. **PCP:** £2,000 deposit + £500 from the dealer + 48 × £295 (£14,160) + £6,500 balloon + £10 fee at the end = **£23,170**: £22,670 from the person and £500 from the dealer. That is £5,170 above the cash price of £18,000. Half is £11,585, reached with payment 31 of 48. Without the balloon payment and the fee at the end: £16,660. 11.9% APR fits these figures.
2. **Hire purchase:** £1,500 deposit + 48 × £315 (£15,120) + £10 fee at the end = **£16,630**. That is £2,630 above £14,000. Half is £8,315, reached with payment 22. 10.1% APR fits these figures.
3. **Missed payments:** example 1 after 22 payments, with 2 missed. Paid: £8,990. Missed: £590. The rest up to half: £11,585 less £8,990 and £590 = £2,005. The person may owe **£2,595**, and more for damage.
4. **Fee paid at the start:** no deposit, 10 × £100 and a £100 fee paid at the start. The person types £100 as the deposit. The total is **£1,100** and half is £550. After 5 payments £600 is paid, so there is nothing more to pay up to half (`?state=fee-at-start`). If the £100 were a fee at the end, £500 would be paid, and £50 would be left to half.

---

## Direction A: Side-by-Side Cost Ledger

- **In the chat:** a short card with the total first, then four lines with icons, "View details" and "Change the figures".
- **In the large window:** the form on the left and the answer on the right. On a phone the answer stands below the form.
- **Extra explanation** stands behind an (i) button next to the field, with its source, as on the rest of the site.
- **What exists today:** the calculation (`VerifyPcpDeal` in `backend/src/Kerbscope.Core/Verifiers/JevVerifiers.cs`), its tool in `car-verifier-mcp` and `POST /api/v1/finance/check` (`#156`, `#157`). The card is `frontend/src/components/chat/FinanceCard.tsx` and the window is `frontend/src/components/FinanceTool.tsx` ([plan](../../../superpowers/plans/2026-12-29-finance-check.md)). "Finance offer" on the home page opens the card (#522).

## Direction B, not chosen: Guided Step-by-Step Deal Breakdown

- **What a driver understands in five seconds:** The chat card puts two side-by-side stat boxes first (the total to keep the car, and the amount above the car price) with two buttons (`View details` and `When can I hand it back?`). Inside the large window, a single-column vertical layout (`max-width: 820 px`) shows a full-width total cost banner at the top, a two-column form grid with a grouped plain-English glossary drawer in the middle, and a full-width traceable sum table plus hand-back card at the bottom.
- **Better than today and rivals:** Same honest non-advice stance, deterministic maths, traceable rows, and Consumer Credit Act 1974 links as Direction A, with a clean top-to-bottom reading order.
- **Trade-off compared with Direction A:** On desktop (`1440 px`), changing a figure in the middle form pushes the traceable breakdown table and hand-back card below the fold, so the driver has to scroll down to see the effect of each edit. Grouping the three term definitions in a single drawer below the form also separates them from the specific fields where a driver first meets those words.
- **Cost to build:** Same low cost as Direction A (pure React + deterministic backend calculation, zero paid AI calls, zero new packages).

## Sources, checked 29 December 2026

- [Consumer Credit Act 1974, section 99](https://www.legislation.gov.uk/ukpga/1974/39/section/99): the right to end the agreement before the final payment falls due. Sums already due stay due.
- [Section 100](https://www.legislation.gov.uk/ukpga/1974/39/section/100): what the person may owe, up to half of the total price, and for damage if they did not take reasonable care.
- [Section 189](https://www.legislation.gov.uk/ukpga/1974/39/section/189): what "deposit" and "total price" mean.
- [The Agreements Regulations 2010, schedule 1](https://www.legislation.gov.uk/uksi/2010/1014/schedule/1): the agreement must show the total amount payable, and the heading of a regulated agreement says "regulated by the Consumer Credit Act 1974".
- Losing the right to end: [section 87](https://www.legislation.gov.uk/ukpga/1974/39/section/87) (the finance company needs a default notice before it ends the agreement for a breach) and the [official form of that notice, paragraph 9](https://www.legislation.gov.uk/uksi/1983/1561/schedule/2) ("This right may be lost if you do not act before the date shown"). That the person then owes the full amount comes from [Shelter's guide for debt advisers](https://england.shelter.org.uk/professional_resources/debt_advice/resources_for_debt_advisers/terminate_a_hire_purchase_agreement). It is a secondary source: we found no official page that says it.
- [The FCA on car finance](https://www.fca.org.uk/consumers/car-finance-complaints): a PCP is a type of hire purchase.

**Left out on purpose:** whether a lender may charge for extra miles after an early end. Sections 99 and 100 do not name it, so the page makes no claim.

## Verification, 29 December 2026

Playwright opened every state at 360, 768 and 1440 px, in light and dark: no sideways scroll, no broken picture, no button or field under 44 px, no page error and no `axe-core` violation. The calculation agreed with a second, separate one for 200,000 made-up agreements. Pictures: `direction-a-{light,dark}-{360,768,1440}.png` show the PCP answer. `direction-a-empty`, `-hire-purchase`, `-missed-payments` and `-error` each have a dark phone and a light laptop.

## Owner decision

The owner chose **Direction A (`Side-by-Side Cost Ledger`)**, for the layout only. On 29 December 2026, asked whether they approved this layout and the layout of the guide page, the owner answered: "Yes, both (Recommended)". An earlier version of this file gave 28 December 2026, but did not record the owner's words.

**The fee at the end** (its label, its info text and its lines in the answer) changed after the answer below. The owner approved the change on 29 December 2026: "Yes, one box for the end fee (Recommended)", over a box for each kind of fee.

**One more sentence:** on 29 December 2026 the owner was asked whether to add that an agreement can set a smaller amount than half, and answered: "Add the sentence (Recommended)". The sentence is "Your agreement may set a smaller amount."

**The words:** on 29 December 2026 the owner was sent the changed legal and money words, and answered "Approve as they are". No lawyer has read the page. One line, that a person may owe up to the full amount after the finance company ends the agreement, has only Shelter's guide for debt advisers behind it. The owner knew this and chose "Approve as they are" over "Approve, lawyer before launch (Recommended)". A change of these words needs a new answer.
