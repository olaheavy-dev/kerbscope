import type { Metadata } from "next";

import { ComparePage } from "@/components/ComparePage";

export const metadata: Metadata = {
  title: "Compare two cars | Kerbscope",
  description:
    "Put two used cars side by side, with their MOT, mileage, tax and what to ask each seller.",
};

export default function Page() {
  return <ComparePage />;
}
