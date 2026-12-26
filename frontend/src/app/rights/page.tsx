import type { Metadata } from "next";

import { RightsChecker } from "@/components/RightsChecker";

export const metadata: Metadata = {
  title: "Your rights with a faulty car | Kerbscope",
  description:
    "Bought a used car with a fault? Enter two dates to see whether you can return it, or ask for a free repair. Free, with no account.",
};

export default function RightsPage() {
  return <RightsChecker />;
}
