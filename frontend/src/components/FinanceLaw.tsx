import type { ReactNode } from "react";

const LAW = "https://www.legislation.gov.uk";

/** The sources of the finance check, as in docs/design-review/2026-review/finance/NOTES.md. */
export const FINANCE_LAW = {
  section87: `${LAW}/ukpga/1974/39/section/87`,
  section99: `${LAW}/ukpga/1974/39/section/99`,
  section100: `${LAW}/ukpga/1974/39/section/100`,
  section189: `${LAW}/ukpga/1974/39/section/189`,
  defaultNotice: `${LAW}/uksi/1983/1561/schedule/2`,
  agreements: `${LAW}/uksi/2010/1014/schedule/1`,
  apr: `${LAW}/uksi/2010/1014/regulation/1`,
  hmrcPcp:
    "https://www.gov.uk/government/publications/revenue-and-customs-brief-1-2019-change-to-the-vat-treatment-of-personal-contract-purchases/revenue-and-customs-brief-1-2019-change-to-the-vat-treatment-of-personal-contract-purchases",
  fca: "https://www.fca.org.uk/consumers/car-finance-complaints",
  shelter:
    "https://england.shelter.org.uk/professional_resources/debt_advice/resources_for_debt_advisers/terminate_a_hire_purchase_agreement",
} as const;

/** It opens beside the chat, because the typed figures are nowhere else and would be gone. */
export function LawLink({
  href,
  isTall = false,
  children,
}: {
  href: string;
  /** For a link that stands alone, and not in a sentence. */
  isTall?: boolean;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`text-text-link font-semibold underline underline-offset-3 ${isTall ? "inline-flex min-h-11 items-center" : ""}`}
    >
      {children}
    </a>
  );
}
