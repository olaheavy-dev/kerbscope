import type { components } from "@/lib/api/schema";

import { parseMoney } from "./money";

type Schemas = components["schemas"];
export type VatMode = Schemas["QuoteVatMode"];
export type QuoteCheckRequest = Schemas["QuoteCheckRequest"];

export interface QuoteLine {
  id: number;
  kind: "work" | "discount";
  description: string;
  amount: string;
  noVat: boolean;
}

export interface QuoteForm {
  lines: QuoteLine[];
  vatMode: VatMode;
  vat: string;
  total: string;
}

/** The most lines, characters and pounds that the API accepts. */
export const MAX_LINES = 50;
export const MAX_DESCRIPTION = 200;
const MAX_POUNDS = 100_000;

export const priceField = (id: number) => `price-${id}`;
export const VAT_FIELD = "stated-vat";
export const TOTAL_FIELD = "stated-total";

function amountProblem(text: string): string | null {
  const amount = parseMoney(text);
  if (amount === null) return "Use pounds and pence, such as 45.50.";
  return Math.abs(amount) > MAX_POUNDS ? "The most we can check is £100,000." : null;
}

function statedProblem(text: string, name: string): string | null {
  if (!text.trim()) return null;
  const amount = parseMoney(text);
  return amount !== null && amount < 0 ? `${name} cannot be less than zero.` : amountProblem(text);
}

/** What is wrong with each field, by the field's id and in the order of the page. */
export function quoteProblems({ lines, vatMode, vat, total }: QuoteForm): Map<string, string> {
  const problems = new Map<string, string>();
  const add = (field: string, problem: string | null) => problem && problems.set(field, problem);

  lines.forEach(({ id, kind, amount }, index) => {
    const name = kind === "discount" ? "discount" : "price";
    const missing = amount.trim() ? null : `Enter the ${name} for line ${index + 1}.`;
    add(priceField(id), missing ?? amountProblem(amount));
  });
  if (vatMode !== "None") add(VAT_FIELD, statedProblem(vat, "The VAT"));
  add(TOTAL_FIELD, statedProblem(total, "The total"));
  return problems;
}

/** Call only when the form has no problems. */
export function toRequest({ lines, vatMode, vat, total }: QuoteForm): QuoteCheckRequest {
  return {
    lines: lines.map(({ kind, description, amount, noVat }) => {
      const pounds = parseMoney(amount) ?? 0;
      return {
        description: description.trim(),
        amountGbp: kind === "discount" ? -Math.abs(pounds) : pounds,
        noVat: vatMode !== "None" && noVat,
      };
    }),
    vatMode,
    statedVatGbp: vatMode === "None" ? null : parseMoney(vat),
    statedTotalGbp: parseMoney(total),
  };
}
