"use client"; // Error boundaries are Client Components.

import type { MouseEvent } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import { ErrorMessage } from "./error-message";

/**
 * Next.js keeps the error on the screen when a link goes to the page that broke. The browser's own way of
 * following a link loads the page again, so the links to the home page skip Next.js here.
 */
function followHomeLinkInBrowser(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest('a[href="/"]')) {
    event.stopPropagation();
  }
}

// Shown in place of a page that threw while rendering, inside the root layout.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col" onClickCapture={followHomeLinkInBrowser}>
      <SiteHeader page="other" />
      <ErrorMessage error={error} retry={retry} />
      <SiteFooter />
    </div>
  );
}
