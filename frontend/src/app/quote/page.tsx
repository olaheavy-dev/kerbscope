import type { Metadata } from "next";

import { QuoteChecker } from "@/components/QuoteChecker";

export const metadata: Metadata = {
  title: "Check a garage quote | Kerbscope",
  description:
    "Type in the lines from a garage quote and see whether the sums and the VAT add up. Free, with no account.",
};

export default function QuotePage() {
  return <QuoteChecker />;
}
