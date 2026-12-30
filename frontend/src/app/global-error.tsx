"use client"; // Error boundaries are Client Components.

import "./globals.css";

import { useLayoutEffect } from "react";

import { LogoSymbol } from "@/components/Logo";
import { showTheme, themeToShow } from "@/lib/theme";

import { ERROR_TITLE, ErrorMessage, useReport } from "./error-message";
import { FONT_CLASS } from "./fonts";

// Replaces the root layout when the layout itself throws, so it brings its own document.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useReport(error);
  // The new document has no colours yet, and React does not run a script that it adds.
  useLayoutEffect(() => {
    try {
      showTheme(themeToShow());
    } catch {
      // Dark, as the colours are without a theme. Nothing stands behind this page if it fails.
    }
  }, []);

  return (
    <html lang="en" className={FONT_CLASS}>
      <body className="bg-bg-primary text-text-primary flex min-h-dvh flex-col antialiased">
        <title>{ERROR_TITLE}</title>
        {/* Only the name. The header of the other pages can be what broke. */}
        <header className="border-border-primary bg-bg-secondary border-b">
          <div className="mx-auto flex min-h-15 max-w-[1320px] items-center gap-2 px-4 text-lg font-bold tracking-[-0.022em] min-[360px]:text-xl sm:px-8">
            <LogoSymbol className="h-[30px] w-auto shrink-0" />
            Kerbscope
          </div>
        </header>
        <ErrorMessage error={error} retry={retry} />
      </body>
    </html>
  );
}
