import { connection } from "next/server";
import { Suspense } from "react";

import { AccountWatch } from "@/components/account/AccountWatch";
import { AccountMenu } from "@/components/account/AccountMenu";
import { MyCars } from "@/components/saved/MyCars";
import { SignInLink } from "@/components/account/SignInLink";
import { isSignInOn } from "@/lib/signIn/settings";

async function Account() {
  // The setting is read on each request, so one build serves every environment.
  await connection();
  if (!isSignInOn()) return null;
  // It reads our own cookie and never asks Neon, so no page waits for Neon.
  const { accountCode, signedInEmail } = await import("@/lib/signIn/neon");
  const email = await signedInEmail();
  return (
    <div data-account className="flex items-center min-[360px]:gap-1 sm:gap-2">
      {/* First, so that the page knows whose it is before anything else in the header runs. */}
      <AccountWatch account={(await accountCode()) ?? null} />
      {email ? (
        <>
          <MyCars />
          <AccountMenu email={email} />
        </>
      ) : (
        <SignInLink />
      )}
    </div>
  );
}

/** In the header of every page: "Sign in", or My cars and the account of the person. Nothing while sign-in is off. */
export function HeaderAccount() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}
