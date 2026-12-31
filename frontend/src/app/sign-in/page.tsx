import type { Metadata } from "next";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import picture from "@/assets/signin-hero.webp";
import { withAccount } from "@/components/account/accountPart";
import { HeaderAccount } from "@/components/account/HeaderAccount";
import { SignInForm } from "@/components/account/SignInForm";
import { PAGE_WIDTH_CLASS, PageFrame } from "@/components/PageParts";
import { returnPath, returnState } from "@/lib/signIn/paths";
import { isSignInOn } from "@/lib/signIn/settings";

export const metadata: Metadata = {
  title: "Sign in | Kerbscope",
  robots: { index: false },
};

// Made for each request, so that its scripts carry the nonce of its policy (src/lib/csp.ts).
export const instant = false;

async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  await connection();
  if (!isSignInOn()) notFound();
  const asked = await searchParams;
  const to = returnPath(asked.to);
  const { signedInEmail } = await import("@/lib/signIn/neon");
  if (await signedInEmail()) redirect(to);

  return (
    <PageFrame>
      <div
        className={`${PAGE_WIDTH_CLASS} grid items-center gap-8 pt-6 pb-16 sm:pt-10 lg:grid-cols-2 lg:gap-14`}
      >
        <div className="border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-5 sm:p-6">
          <div>
            <h1 className="text-text-primary text-3xl leading-tight font-semibold tracking-tight text-balance">
              Sign in to save cars
            </h1>
            <p className="text-text-secondary mt-2 max-w-[60ch] text-base leading-relaxed">
              Checking a car is always free with no account. Sign in only to keep saved cars and
              conversations. No password needed.
            </p>
          </div>
          <SignInForm to={to} arrivedWith={returnState(asked.state)} />
        </div>
        <Image
          src={picture}
          alt="Miniature royal blue garage tray with two parked hatchbacks, a brass key and a blank envelope"
          sizes="(min-width: 1024px) 460px, (min-width: 520px) 460px, 90vw"
          className="mx-auto h-auto w-full max-w-[460px]"
          preload
        />
      </div>
    </PageFrame>
  );
}

export default withAccount(SignInPage, <HeaderAccount />);
