/**
 * The people and services that "Talk to a person" offers (#286). Each was read on its official page on
 * the date it carries. Open every page again every six months, and before the words change: compare the
 * name, nation, link, phone number, opening rules and time limits, then move the date.
 */
export const NATIONS = ["England", "Wales", "Scotland", "Northern Ireland"] as const;
export type Nation = (typeof NATIONS)[number];

export interface Contact {
  name: string;
  /** Where the service or the page applies. */
  nation: Nation | "Great Britain" | "United Kingdom";
  link: string;
  /** Only when the official page gives one. */
  phone?: string;
  checked: string;
}

const CHECKED = "2026-12-28";
const CITIZENS_ADVICE = "https://www.citizensadvice.org.uk";
const CONSUMER_HELP = "consumer/get-more-help/if-you-need-more-help-about-a-consumer-issue/";

export const CONTACTS = {
  england: {
    name: "Citizens Advice in England",
    nation: "England",
    link: `${CITIZENS_ADVICE}/${CONSUMER_HELP}`,
    phone: "0808 223 1133",
    checked: CHECKED,
  },
  wales: {
    name: "Citizens Advice in Wales",
    nation: "Wales",
    link: `${CITIZENS_ADVICE}/wales/${CONSUMER_HELP}`,
    phone: "0808 223 1133",
    checked: CHECKED,
  },
  scotland: {
    name: "Advice Direct Scotland",
    nation: "Scotland",
    link: "https://www.consumeradvice.scot/contact-us/",
    phone: "0808 164 6000",
    checked: CHECKED,
  },
  northernIreland: {
    name: "Consumerline in Northern Ireland",
    nation: "Northern Ireland",
    link: "https://www.economy-ni.gov.uk/articles/consumerline-know-your-rights",
    phone: "0300 123 62 62",
    checked: CHECKED,
  },
  motProblems: {
    name: "GOV.UK",
    nation: "Great Britain",
    link: "https://www.gov.uk/getting-an-mot/problems-with-your-test-result",
    checked: CHECKED,
  },
  motNorthernIreland: {
    name: "nidirect",
    nation: "Northern Ireland",
    link: "https://www.nidirect.gov.uk/articles/after-mot-vehicle-test",
    phone: "0300 200 7862",
    checked: CHECKED,
  },
  /** A mistake on an MOT record: the mileage, or a test that is missing. */
  motRecordMistake: {
    name: "GOV.UK",
    nation: "Great Britain",
    link: "https://www.gov.uk/report-a-mistake-on-your-mot-record",
    checked: CHECKED,
  },
  askDva: {
    name: "Ask DVA",
    nation: "Northern Ireland",
    link: "https://www.nidirect.gov.uk/ask-dva",
    checked: CHECKED,
  },
  dvla: {
    name: "GOV.UK",
    nation: "United Kingdom",
    link: "https://www.gov.uk/change-vehicle-details-registration-certificate",
    checked: CHECKED,
  },
  // "For free" comes from its own answer, checked on the same date:
  // https://www.themotorombudsman.org/knowledge/is-the-motor-ombudsmans-alternative-dispute-resolution-adr-service-free-of-charge-for-consumers/
  motorOmbudsman: {
    name: "The Motor Ombudsman",
    nation: "United Kingdom",
    link: "https://www.themotorombudsman.org/consumers/make-a-complaint/",
    checked: CHECKED,
  },
  financialOmbudsman: {
    name: "Financial Ombudsman",
    nation: "United Kingdom",
    link: "https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/car-finance",
    checked: CHECKED,
  },
} satisfies Record<string, Contact>;

export const CONSUMER_SERVICE: Record<Nation, Contact> = {
  England: CONTACTS.england,
  Wales: CONTACTS.wales,
  Scotland: CONTACTS.scotland,
  "Northern Ireland": CONTACTS.northernIreland,
};
