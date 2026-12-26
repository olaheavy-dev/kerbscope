import type { Metadata } from "next";

import { ComparePage } from "@/components/ComparePage";

export const metadata: Metadata = {
  title: "Compare two cars | Kerbscope",
  description: "Put two used cars side by side, with the main answer about each one.",
};

export default function Page() {
  return <ComparePage />;
}
