import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";

// The home page, the car page, the quote page, the rights page, the report card and the page with two cars in WebKit, the engine
// behind Safari and every browser on an iPhone in the UK. Pictures are compared in Chromium only (playwright.config.ts).
export default defineConfig({
  ...base,
  testMatch: [
    "home-workspace.spec.ts",
    "case-file.spec.ts",
    "quote.spec.ts",
    "rights.spec.ts",
    "report-card.spec.ts",
    "compare.spec.ts",
  ],
  ignoreSnapshots: true,
  projects: [
    { name: "safari", use: { ...devices["Desktop Safari"], colorScheme: "dark" } },
    { name: "iphone", use: { ...devices["iPhone 15"], colorScheme: "light" } },
  ],
});
