"use client"; // Error boundaries are Client Components.

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import { ErrorMessage } from "./error-message";

// Shown in place of a page that threw while rendering, inside the root layout.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader page="other" />
      <ErrorMessage error={error} retry={retry} />
      <SiteFooter />
    </div>
  );
}
