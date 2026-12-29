import type { Metadata } from "next";
import Link from "next/link";

import { MAIN_ACTION_CLASS, Recovery } from "@/components/Recovery";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Page not found | Kerbscope" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader page="other" />
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center px-4 sm:px-8">
        <Recovery
          title="We could not find that page"
          badge="404 ERR"
          actions={
            <Link href="/" className={MAIN_ACTION_CLASS}>
              Check a car on the home page
            </Link>
          }
        >
          <p>The page may have moved, or the address may have a mistake in it.</p>
        </Recovery>
      </main>
      <SiteFooter />
    </div>
  );
}
