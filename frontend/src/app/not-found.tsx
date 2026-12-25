import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader page="other" />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="text-text-secondary">
          There is nothing at this address. It may have moved, or the link may be wrong.
        </p>
        <p>
          <Link
            href="/"
            className="text-text-link inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Go to the home page
          </Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
