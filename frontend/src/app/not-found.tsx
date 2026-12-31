import type { Metadata } from "next";
import Link from "next/link";

import { HeaderAccount } from "@/components/account/HeaderAccount";
import { DeadEndPicture } from "@/components/BeamPictures";
import { MAIN_ACTION_CLASS, Recovery } from "@/components/Recovery";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Page not found | Kerbscope" };

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader page="other" account={<HeaderAccount />} />
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center px-4 sm:px-8">
        <Recovery
          title="We could not find that page"
          picture={<DeadEndPicture />}
          actions={
            <Link href="/" className={MAIN_ACTION_CLASS}>
              Check a car on the home page
            </Link>
          }
        >
          <p>Check the address, or go to the home page.</p>
        </Recovery>
      </main>
      <SiteFooter />
    </div>
  );
}
