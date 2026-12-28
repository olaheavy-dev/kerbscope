import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config";

const PAGE_PORT = 3101;
const API_PORT = 5101;

// Whole journeys: a browser, the production build and the real API with its made-up sample cars.
// Only development and testing have those cars: with no key, a live server does not start (#314).
// Nothing here prepares an answer, so these fail when the page and the API stop agreeing.
// The API starts with `env -i`, which gives it none of this machine's settings. It can never use a
// live DVLA or DVSA key, an AI key or a database. The first test checks the services and the AI.
export default defineConfig({
  ...base,
  testDir: "./journeys",
  ignoreSnapshots: true,
  use: { ...base.use, baseURL: `http://127.0.0.1:${PAGE_PORT}` },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: [
        'env -i PATH="$PATH" HOME="$HOME" DOTNET_ROOT="$DOTNET_ROOT" ASPNETCORE_ENVIRONMENT=Testing',
        `ASPNETCORE_URLS=http://127.0.0.1:${API_PORT}`,
        // Every journey comes from this computer, so together they are one visitor (#62). journeys/limits.spec.ts
        // comes from its own address and reaches a limit that stays as it is, the day's ratings.
        "VisitorLimits__Burst=10000 VisitorLimits__AtOnce=100 VisitorLimits__CarChecksPerDay=10000",
        "dotnet ../backend/src/Kerbscope.Api/bin/Release/net11.0/Kerbscope.Api.dll",
      ].join(" "),
      url: `http://127.0.0.1:${API_PORT}/health/live`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "cp -R .next/static .next/standalone/.next/ && node .next/standalone/server.js",
      url: `http://127.0.0.1:${PAGE_PORT}`,
      env: {
        PORT: String(PAGE_PORT),
        HOSTNAME: "127.0.0.1",
        NEXT_TELEMETRY_DISABLED: "1",
        API_BASE_URL: `http://127.0.0.1:${API_PORT}`,
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
