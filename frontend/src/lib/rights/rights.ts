import { formatDate } from "@/lib/vehicles/dates";

import type { PaymentMethod, RightsReport } from "./rightsForm";

// The API works out the stage and the dates. This file puts them in plain words, and each statement
// names the part of the law that it comes from.

const ACT = "https://www.legislation.gov.uk/ukpga/2015/15/section";

export interface Source {
  name: string;
  href: string;
}

const section = (number: number, part = ""): Source => ({
  name: `section ${number}${part}`,
  href: `${ACT}/${number}`,
});

export interface Statement {
  text: string;
  sources: readonly Source[];
}

export const STAGES = [
  {
    tier: "ShortTermRightToReject",
    name: "The first 30 days",
    text: "You can return a faulty car and get all your money back.",
    sources: [section(20), section(22)],
  },
  {
    tier: "SixMonthRepairOrReplace",
    name: "Up to six months",
    text: "You can ask for a free repair or a replacement. If that does not work, you can ask for money back.",
    sources: [section(23), section(24)],
  },
  {
    tier: "BeyondSixMonths",
    name: "After six months",
    text: "You can still ask, but you must show that the fault was there when you got the car. The time limit for court is usually six years, or five years in Scotland.",
    sources: [
      section(19, "(14)"),
      {
        name: "England and Wales",
        href: "https://www.legislation.gov.uk/ukpga/1980/58/section/5",
      },
      {
        name: "Northern Ireland",
        href: "https://www.legislation.gov.uk/nisi/1989/1339/article/4",
      },
      { name: "Scotland", href: "https://www.legislation.gov.uk/ukpga/1973/52/section/6" },
    ],
  },
] as const satisfies readonly (Statement & { tier: RightsReport["tier"]; name: string })[];

/** The same day some years later. 29 February becomes 1 March in a year without one. */
function yearsLater(day: string, years: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.toISOString().slice(0, 10);
}

export interface RightsAnswer {
  headline: string;
  statements: readonly Statement[];
  /** Who else can owe the person money, by how they paid. The page keeps it in a row that opens and closes. */
  payment?: {
    title: string;
    hint: string;
    /** The row starts open when it holds a time limit that the person has no other sign of. */
    isOpen: boolean;
    statements: readonly Statement[];
  };
}

export const isFinance = (payment: PaymentMethod): payment is "HpFinance" | "PcpFinance" =>
  payment === "HpFinance" || payment === "PcpFinance";

/** Said first, because the time limit for court passes whatever stage the fault is in. */
function courtLimit(received: string, today: string): Statement[] {
  const isOver = (years: number) => yearsLater(received, years) < today;
  if (!isOver(5)) return [];
  return [
    {
      text: isOver(6)
        ? "You got the car more than six years ago, so it may be too late to go to court."
        : "You got the car more than five years ago, so in Scotland it may be too late to go to court.",
      sources: STAGES[2].sources.slice(1),
    },
  ];
}

/** What the person can do now. Only for a car from a dealer. */
export function rightsAnswer(
  { tier, lastDayToReject, lastDayOfSixMonths }: RightsReport,
  received: string,
  payment: PaymentMethod,
  today: string,
): RightsAnswer | null {
  if (!lastDayToReject || !lastDayOfSixMonths) return null;

  // On hire purchase, the law's "trader" is the one who hires out the car (section 7).
  const onFinance = isFinance(payment);
  const trader = onFinance ? "finance company" : "dealer";
  const notes = paymentStatements(payment);
  // On finance these say whom to write to, so they stay with the answer.
  const first = onFinance ? notes : [];
  const alsoAsk = onFinance ? {} : { payment: { ...PAYMENT_ROW[payment], statements: notes } };

  const repair: Statement = {
    text: `The ${trader} must do this in a reasonable time and pay for it, with parts and labour. You cannot insist on a repair or a replacement that is impossible, or that costs far more than the other.`,
    sources: [section(23, "(2) to (4)")],
  };
  const moneyBack: Statement = {
    text: `If one repair or replacement does not put it right, if it takes too long, or if neither is possible, you can keep the car and ask for some money back, or return it. The ${trader} can lower the refund for the use you have had.`,
    sources: [section(24, "(5)"), section(24, "(8) and (10)")],
  };
  const thirtyDaysOver: Statement = {
    text: `The 30 days to return the car for a full refund ended on ${formatDate(lastDayToReject)}. If you asked for a repair before then, you may have longer.`,
    sources: [section(22, "(3), (6) and (7)")],
  };

  switch (tier) {
    case "ShortTermRightToReject":
      return {
        headline:
          lastDayToReject === today
            ? "If the car is faulty, today is the last day to return it for a full refund"
            : `If the car is faulty, you can return it for a full refund until ${formatDate(lastDayToReject)}`,
        statements: [
          ...first,
          {
            text: `Tell the ${onFinance ? "finance company and the dealer" : "dealer"} clearly that you are rejecting the car, and why. Do it in writing and keep a copy.`,
            sources: [section(20, "(5) and (6)")],
          },
          {
            text: "You will need to show that the fault was there when you got the car. A report from another garage can help.",
            sources: [section(19, "(3) and (14)"), NIDIRECT],
          },
          {
            text: `When the ${trader} agrees to the refund, you must get it within 14 days, with no fee.${onFinance ? " The refund is what you have paid so far." : ""}`,
            sources: [section(20, onFinance ? "(14), (15) and (17)" : "(15) and (17)")],
          },
          {
            text: "You can ask for a free repair instead. The 30 days stop while you wait. If the car is still faulty when you get it back, you have at least 7 more days to return it.",
            sources: [section(22, "(6) and (7)"), section(23)],
          },
        ],
        ...alsoAsk,
      };
    case "SixMonthRepairOrReplace":
      return {
        headline: "If the car is faulty, you can ask for a free repair or a replacement",
        statements: [
          ...courtLimit(received, today),
          ...first,
          {
            text: `You noticed the fault within six months, so the law treats it as there from the start. This does not apply if the ${trader} shows that it was not there, or to some kinds of fault, such as normal wear.`,
            sources: [section(19, "(14) and (15)")],
          },
          repair,
          moneyBack,
          thirtyDaysOver,
        ],
        ...alsoAsk,
      };
    case "BeyondSixMonths":
      return {
        headline: "You can still ask for a repair, but you must show that the fault was there",
        statements: [
          ...courtLimit(received, today),
          ...first,
          {
            text: `You noticed the fault after the first six months, which ended on ${formatDate(lastDayOfSixMonths)}. So you must show that it was there when you got the car. A report from another garage can help.`,
            sources: [section(19, "(14)")],
          },
          repair,
          moneyBack,
          thirtyDaysOver,
        ],
        ...alsoAsk,
      };
    default:
      return null;
  }
}

/** What the short card says, with the exact sections. Everything else is in the window. */
export interface RightsInShort {
  /** Whom the person asks. On finance the window says why it is usually both. */
  whoToAsk: string;
  /** The end of the 30 days, or the last day of them. */
  thirtyDays: { name: string; day: string };
  /** What a person must not miss, when they read only the card. */
  notes: readonly Statement[];
  /** Where the headline and the facts come from, in the Consumer Rights Act 2015. */
  sources: string;
}

export function rightsInShort(
  { tier, lastDayToReject }: RightsReport,
  received: string,
  payment: PaymentMethod,
  today: string,
): RightsInShort | null {
  if (!lastDayToReject) return null;
  const onFinance = isFinance(payment);
  const isFirst = tier === "ShortTermRightToReject";
  const sections = [
    ...(onFinance ? ["7"] : []),
    ...(tier === "BeyondSixMonths" ? ["19(14)"] : []),
    ...(isFirst ? ["20", "22"] : ["22", "23"]),
  ];
  const refund: Statement = {
    text: "The refund is what you have paid so far.",
    sources: [section(20, "(14)")],
  };
  const longer: Statement = {
    text: "If you asked for a repair before the 30 days ended, you may have longer.",
    sources: [section(22, "(6) and (7)")],
  };
  return {
    whoToAsk: onFinance ? "The finance company and the dealer" : "The dealer",
    thirtyDays: {
      name: isFirst ? "Last day for a full refund" : "The 30 days ended on",
      day: lastDayToReject,
    },
    notes: isFirst ? (onFinance ? [refund] : []) : [...courtLimit(received, today), longer],
    sources: `sections ${sections.slice(0, -1).join(", ")} and ${sections.at(-1)}`,
  };
}

export const PRIVATE_SALE: RightsAnswer = {
  headline: "The dealer rules do not cover a private sale",
  statements: [
    {
      text: "The 30 day and six month rules are only for a car from a dealer.",
      sources: [section(2, "(2)")],
    },
    {
      text: "The car must still match how the seller described it. Keep the advert and your messages.",
      sources: [
        {
          name: "Sale of Goods Act 1979, section 13",
          href: "https://www.legislation.gov.uk/ukpga/1979/54/section/13",
        },
      ],
    },
    {
      text: "The seller must have the right to sell the car.",
      sources: [
        {
          name: "Sale of Goods Act 1979, section 12",
          href: "https://www.legislation.gov.uk/ukpga/1979/54/section/12",
        },
      ],
    },
    {
      text: "Someone who sells cars as a business is a dealer, even if the advert says private.",
      sources: [section(2, "(2)")],
    },
  ],
};

const creditAct = (number: number, part = ""): Source => ({
  name: `Consumer Credit Act 1974, section ${number}${part}`,
  href: `https://www.legislation.gov.uk/ukpga/1974/39/section/${number}`,
});
const OMBUDSMAN: Source = {
  name: "Financial Ombudsman Service",
  href: "https://www.financial-ombudsman.org.uk/consumers/complaints-can-help/credit-borrowing-money/goods-services-bought-credit",
};

/** The Act gives the buyer no help with proof in the first 30 days. nidirect says what follows from that. */
const NIDIRECT: Source = {
  name: "nidirect, buying a car",
  href: "https://www.nidirect.gov.uk/articles/buying-new-or-used-car",
};

const CITIZENS_ADVICE: Source = {
  name: "Citizens Advice",
  href: "https://www.citizensadvice.org.uk/consumer/somethings-gone-wrong-with-a-purchase/getting-your-money-back-if-you-paid-by-card-or-paypal/",
};

/** A chargeback is a rule of the card networks, not a law, so its source is the Ombudsman. */
const CHARGEBACK =
  "It can sometimes get your card payment back. You usually have about 120 days, and they do not have to try.";

const PAYMENT_ROW: Record<"CreditCard" | "Cash", { title: string; hint: string; isOpen: boolean }> =
  {
    CreditCard: {
      title: "You paid by credit card",
      // The row is closed, so the line says that waiting can cost this chance.
      hint: "You may also be able to claim from the card company. A chargeback has a time limit.",
      isOpen: false,
    },
    Cash: {
      title: "If you paid by debit card or with a loan",
      hint: "Who else to ask: your bank or the lender.",
      isOpen: true,
    },
  };

/** What paying this way changes, and where else to ask when the main rule does not apply. */
function paymentStatements(payment: PaymentMethod): Statement[] {
  if (payment === "CreditCard") {
    return [
      {
        text: "You paid by credit card. If the car's cash price was more than £100 and not more than £30,000, you may also be able to claim from the card company. That can be so even if you paid only the deposit by card.",
        sources: [creditAct(75), OMBUDSMAN],
      },
      {
        text: "This rule is not for a charge card, which you must pay off in full each time. A credit card still counts if you choose to pay it off in full.",
        sources: [creditAct(75, "(3)"), OMBUDSMAN],
      },
      {
        text: "If you paid through another company, such as PayPal, the card company might say no to this rule. You can still ask.",
        sources: [creditAct(75, "(1)"), CITIZENS_ADVICE],
      },
      {
        text: "The card company may also be responsible for what the dealer told you before you bought the car, whatever the price.",
        sources: [creditAct(56, "(1) and (2)")],
      },
      {
        text: `If these rules do not cover you, ask the card company about a chargeback soon. ${CHARGEBACK}`,
        sources: [OMBUDSMAN, CITIZENS_ADVICE],
      },
    ];
  }
  if (!isFinance(payment)) {
    return [
      {
        text: "The rule that can make a credit card company responsible too does not cover a debit card, a bank transfer, cash or a general bank loan.",
        sources: [creditAct(75), OMBUDSMAN],
      },
      {
        text: `If you paid by debit card, ask your bank about a chargeback soon. ${CHARGEBACK}`,
        sources: [OMBUDSMAN, CITIZENS_ADVICE],
      },
      {
        text: "If the dealer arranged a loan for this car, the lender may be responsible too. Ask the lender, or get free help.",
        sources: [creditAct(75), OMBUDSMAN],
      },
    ];
  }
  return [
    {
      text: "With this kind of finance, the finance company usually owns the car until you finish paying. So these rights are usually against the finance company, not the dealer. Write to both.",
      sources: [section(7)],
    },
    {
      text: "What the dealer told you about the car before you signed usually counts as if the finance company said it too. Keep the advert and your messages.",
      sources: [creditAct(56, "(1) and (2)")],
    },
  ];
}

export const LIMITS: readonly Statement[] = [
  {
    text: "The dealer told you about the fault before you bought the car, or you looked at the car and should have seen it.",
    sources: [section(9, "(4)")],
  },
  {
    text: "The car is as good as a reasonable person would expect for its age, mileage and price.",
    sources: [section(9, "(2)")],
  },
  { text: "You bought the car mainly for a business.", sources: [section(2, "(3)")] },
  {
    text: "You bought it second hand at a public auction that you could go to in person.",
    sources: [section(2, "(5)")],
  },
];

interface Quotation extends Source {
  words: string;
}

const quote = (number: number, part: string, words: string): Quotation => ({
  ...section(number, part),
  words,
});

const SIX_MONTHS_RULE = quote(
  19,
  "(14)",
  "For the purposes of subsections (3)(b) and (c) and (4), goods which do not conform to the contract at any time within the period of six months beginning with the day on which the goods were delivered to the consumer must be taken not to have conformed to it on that day.",
);
const SIX_MONTHS_EXCEPTIONS = quote(
  19,
  "(15)",
  "Subsection (14) does not apply if— (a) it is established that the goods did conform to the contract on that day, or (b) its application is incompatible with the nature of the goods or with how they fail to conform to the contract.",
);
const REPAIR_RULE = quote(
  23,
  "(2)",
  "If the consumer requires the trader to repair or replace the goods, the trader must— (a) do so within a reasonable time and without significant inconvenience to the consumer, and (b) bear any necessary costs incurred in doing so (including in particular the cost of any labour, materials or postage).",
);

/** The law's own words, copied from legislation.gov.uk on 25 December 2026. */
export const LAW_WORDS: Record<(typeof STAGES)[number]["tier"], readonly Quotation[]> = {
  ShortTermRightToReject: [
    quote(
      22,
      "(3)",
      "The time limit for exercising the short-term right to reject (unless subsection (4) applies) is the end of 30 days beginning with the first day after these have all happened— (a) ownership or (in the case of a contract for the hire of goods, a hire-purchase agreement or a conditional sales contract) possession of the goods has been transferred to the consumer, (b) the goods have been delivered, and (c) where the contract requires the trader to install the goods or take other action to enable the consumer to use them, the trader has notified the consumer that the action has been taken.",
    ),
    quote(
      20,
      "(15)",
      "A refund under this section must be given without undue delay, and in any event within 14 days beginning with the day on which the trader agrees that the consumer is entitled to a refund.",
    ),
  ],
  SixMonthRepairOrReplace: [SIX_MONTHS_RULE, SIX_MONTHS_EXCEPTIONS, REPAIR_RULE],
  BeyondSixMonths: [SIX_MONTHS_RULE, SIX_MONTHS_EXCEPTIONS, REPAIR_RULE],
};
