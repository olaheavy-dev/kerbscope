import { defineConfig, devices } from "@playwright/test";

import { WEB_PORT } from "./containers/compose";
import base from "./playwright.config";

// The whole app in its containers (#167): the pages, the API and Postgres, started by Compose from
// the root compose.yaml. The API has no key, so it runs with its made-up sample cars, which only
// development and testing have (#314). Run it with `make e2e-containers`.
export default defineConfig({
  ...base,
  testDir: "./containers",
  ignoreSnapshots: true,
  // One at a time: the last test stops the API.
  workers: 1,
  globalSetup: "./containers/start.ts",
  globalTeardown: "./containers/stop.ts",
  webServer: undefined,
  use: { ...base.use, baseURL: `http://127.0.0.1:${WEB_PORT}` },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], colorScheme: "light" } }],
});
