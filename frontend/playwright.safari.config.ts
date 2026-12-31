import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";

// The home page and its example, the car window, the colour of the car, the quote and rights windows, the report card, the two cars compared, the info button, the tour, the credits, the guides, the finance check, saving, the replies to other questions and very large letters in WebKit, the engine
// behind Safari and every browser on an iPhone in the UK. Pictures are compared in Chromium only (playwright.config.ts).
export default defineConfig({
  ...base,
  testMatch: [
    "early-typing.spec.ts",
    "focus-is-kept.spec.ts",
    "follow-one-fault.spec.ts",
    "home-workspace.spec.ts",
    "home-sections.spec.ts",
    "heading-contrast.spec.ts",
    "car-window.spec.ts",
    "car-colour.spec.ts",
    "quote.spec.ts",
    "chat-back.spec.ts",
    "rights.spec.ts",
    "report-card-chat.spec.ts",
    "compare.spec.ts",
    "scope.spec.ts",
    "info-button.spec.ts",
    "tour.spec.ts",
    "credits.spec.ts",
    "finance.spec.ts",
    "guides.spec.ts",
    "large-text.spec.ts",
    "saved.spec.ts",
    "sign-in.spec.ts",
  ],
  ignoreSnapshots: true,
  projects: [
    { name: "safari", use: { ...devices["Desktop Safari"], colorScheme: "dark" } },
    { name: "iphone", use: { ...devices["iPhone 15"], colorScheme: "light" } },
  ],
});
