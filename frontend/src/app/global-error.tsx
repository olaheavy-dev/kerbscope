"use client"; // Error boundaries are Client Components.

import "./globals.css";

import { useLayoutEffect } from "react";

import { showTheme, themeToShow } from "@/lib/theme";

import { ErrorMessage } from "./error-message";
import { FONT_CLASS } from "./fonts";

// Replaces the root layout when the layout itself throws, so it brings its own document.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  // The new document has no colours yet, and React does not run a script that it adds.
  useLayoutEffect(() => showTheme(themeToShow()), []);

  return (
    <html lang="en" className={FONT_CLASS}>
      <body className="bg-bg-primary text-text-primary flex min-h-dvh flex-col antialiased">
        <title>Something went wrong | Kerbscope</title>
        <ErrorMessage error={error} retry={retry} />
      </body>
    </html>
  );
}
