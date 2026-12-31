import { connection } from "next/server";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account/AccountMenu";
import { MyCars } from "@/components/saved/MyCars";
import { SignInLink } from "@/components/account/SignInLink";
import { isSignInOn } from "@/lib/signIn/settings";

async function Account() {
  // The setting is read on each request, so one build serves every environment.
  await connection();
  if (!isSignInOn()) return null;
  // It reads our own cookie and never asks Neon, so no page waits for Neon.
  const { signedInEmail } = await import("@/lib/signIn/neon");
  const email = await signedInEmail();
  return (
    <div data-account className="flex items-center min-[360px]:gap-1 sm:gap-2">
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
