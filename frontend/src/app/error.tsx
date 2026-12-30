"use client"; // Error boundaries are Client Components.

import { type MouseEvent, useEffect } from "react";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import { ERROR_TITLE, ErrorMessage, useReport } from "./error-message";

/**
 * Next.js keeps the error on the screen when a link goes to the page that broke. The browser's own way of
 * following a link loads the page again, so the links to the home page in the header and the footer skip Next.js here.
 */
function followHomeLinkInBrowser(event: MouseEvent) {
  if (event.target instanceof Element && event.target.closest(':is(header, footer) a[href="/"]')) {
    event.stopPropagation();
  }
}

// Shown in place of a page that threw while rendering, inside the root layout.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useReport(error);
  // The page that broke has its own title in the document, and the browser shows the first one only.
  useEffect(() => {
    const before = document.title;
    document.title = ERROR_TITLE;
    return () => {
      // Another page has already put its own title there.
      if (document.title === ERROR_TITLE) document.title = before;
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col" onClickCapture={followHomeLinkInBrowser}>
      <SiteHeader page="other" />
      <ErrorMessage error={error} retry={retry} />
      <SiteFooter />
    </div>
  );
}
