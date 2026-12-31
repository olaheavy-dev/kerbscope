import { connection } from "next/server";
import { Suspense } from "react";

import { AccountMenu } from "@/components/account/AccountMenu";
import { SignInLink } from "@/components/account/SignInLink";
import { isSignInOn } from "@/lib/signIn/settings";

async function Account() {
  // The setting is read on each request, so one build serves every environment.
  await connection();
  if (!isSignInOn()) return null;
  // It reads our own cookie and never asks Neon, so no page waits for Neon.
  const { signedInEmail } = await import("@/lib/signIn/neon");
  const email = await signedInEmail();
  return <div data-account>{email ? <AccountMenu email={email} /> : <SignInLink />}</div>;
}

/** In the header of every page: "Sign in", or the account of the person. Nothing while sign-in is off. */
export function HeaderAccount() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}
