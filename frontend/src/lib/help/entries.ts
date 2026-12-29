import { isFinance } from "@/lib/rights/rights";
import type { PaymentMethod } from "@/lib/rights/rightsForm";

/**
 * What we know about who the person dealt with. "garage" is the business that gave a repair quote. The
 * others say who sold the car. Words typed in the chat never make a seller a "dealer".
 */
export type Seller = "dealer" | "garage" | "private" | "auction" | "unclear" | "not-asked";

/**
 * The one place that decides the entries that only fit a business. The Motor Ombudsman and the finance
 * entry are offered only when we know that there is one, and finance only when the car is on finance.
 */
export function dealerOnlyEntries(seller: Seller, payment?: PaymentMethod) {
  return {
    ombudsman: seller === "dealer" || seller === "garage",
    finance: seller === "dealer" && payment !== undefined && isFinance(payment),
  };
}
