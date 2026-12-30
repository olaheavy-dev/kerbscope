/** The one place for prices. They include VAT. */
export const PRICES = { free: "£0", one: "£9.99", three: "£14.99" } as const;

/**
 * Shows the paid check in the price section of the home page. Off until there is something to sell: a data supplier
 * who lets us sell its results, a payment company, terms, and a refund rule (#200).
 */
export const PAID_CHECKS_ON = false;
