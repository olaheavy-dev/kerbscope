import type { Metadata } from "next";

import { Pricing } from "@/components/Pricing";
import { PAID_CHECKS_ON } from "@/lib/pricing";

export const metadata: Metadata = {
  title: "Pricing | Kerbscope",
  description: "What Kerbscope checks for free, and what it does not check.",
};

export default function PricingPage() {
  return <Pricing isPaidOn={PAID_CHECKS_ON} />;
}
