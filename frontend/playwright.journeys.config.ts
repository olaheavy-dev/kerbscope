import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";
import { originFor, ports } from "./browser-ports";

// Whole journeys: a browser, the production build and the real API with its made-up sample cars.
// Only development and testing have those cars: with no key, a live server does not start (#314).
// Nothing here prepares an answer, so these fail when the page and the API stop agreeing.
// The API starts with `env -i`, which gives it none of this machine's settings. It can never use a
// live DVLA or DVSA key, an AI key or a database. The first test checks the services and the AI.
export default defineConfig({
  ...base,
  testDir: "./journeys",
  ignoreSnapshots: true,
  use: { ...base.use, baseURL: originFor(ports.page) },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: [
        // First it refuses a build of older code (#490).
        'node scripts/check-api.mts && env -i PATH="$PATH" HOME="$HOME" DOTNET_ROOT="$DOTNET_ROOT" ASPNETCORE_ENVIRONMENT=Testing',
        // Every journey comes from this computer, so together they are one visitor (#62). journeys/limits.spec.ts
        // comes from its own address and reaches a limit that stays as it is, the day's ratings.
        "VisitorLimits__Burst=10000 VisitorLimits__AtOnce=100 VisitorLimits__CarChecksPerDay=10000",
        `ASPNETCORE_URLS=${originFor(ports.api)}`,
        "dotnet ../backend/src/Kerbscope.Api/bin/Release/net11.0/Kerbscope.Api.dll",
      ].join(" "),
      port: ports.api,
      wait: { stdout: /(?<kerbscope_api_ready>Now listening on:)/ },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command:
        "node scripts/build.mts --check && cp -R .next/static .next/standalone/.next/ && cp -R public .next/standalone/ && node .next/standalone/server.js",
      port: ports.page,
      wait: { stdout: /(?<kerbscope_web_ready>Ready in )/ },
      env: {
        PORT: String(ports.page),
        HOSTNAME: "127.0.0.1",
        NEXT_TELEMETRY_DISABLED: "1",
        API_BASE_URL: originFor(ports.api),
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
