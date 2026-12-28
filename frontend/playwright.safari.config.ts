import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";

// The home page, the car page, the quote and rights windows, the report card (on its page and in the chat), the page with two cars and the replies to other questions in WebKit, the engine
// behind Safari and every browser on an iPhone in the UK. Pictures are compared in Chromium only (playwright.config.ts).
export default defineConfig({
  ...base,
  testMatch: [
    "early-typing.spec.ts",
    "home-workspace.spec.ts",
    "case-file.spec.ts",
    "quote.spec.ts",
    "rights.spec.ts",
    "report-card.spec.ts",
    "report-card-chat.spec.ts",
    "compare.spec.ts",
    "scope.spec.ts",
  ],
  ignoreSnapshots: true,
  projects: [
    { name: "safari", use: { ...devices["Desktop Safari"], colorScheme: "dark" } },
    { name: "iphone", use: { ...devices["iPhone 15"], colorScheme: "light" } },
  ],
});
