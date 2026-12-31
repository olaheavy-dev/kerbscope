"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { endOldChat } from "@/lib/saved/comeBack";
import { showAccount, watchAccount } from "@/lib/saved/person";

/** In the header of every page while sign-in is on. It shows nothing (src/lib/saved/person.ts). */
export function AccountWatch({ account }: { account: string | null }) {
  const router = useRouter();
  useEffect(() => showAccount(account), [account]);
  useEffect(() => watchAccount(() => router.refresh()), [router]);
  useEffect(() => endOldChat(), []);
  return null;
}
