import { defineConfig, devices } from "@playwright/test";

import { originFor, ports } from "./browser-ports";

const CI = Boolean(process.env.CI);

// Set by scripts/e2e-docker.sh (CI, make screenshots-frontend): Chromium in Playwright's Linux
// image, the one place screenshots are compared, because fonts and rendering differ by machine.
const BROWSER_SERVER = process.env.PLAYWRIGHT_BROWSER_SERVER;

// End-to-end tests against the production build, served as the container serves it: the
// standalone server. `make check` builds first; run them alone with `make e2e-frontend`, or with
// the screenshots via `make e2e-frontend E2E_DOCKER=1`.
export default defineConfig({
  testDir: "./e2e",
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI
    ? [["./port-reporter.ts"], ["github"], ["list"]]
    : [["./port-reporter.ts"], ["list"]],
  globalSetup: "./browser-ports.ts",
  // Leave room for the other worktree when running two local suites together.
  workers: process.env.E2E_PORT && !process.env.GITHUB_ACTIONS ? 2 : undefined,
  ignoreSnapshots: !BROWSER_SERVER,
  // CI never updates a baseline: a page without one fails until it is made and committed.
  updateSnapshots: CI ? "none" : "missing",
  // A small, fixed number of pixels and a strict colour threshold, so that a missing icon or an old colour fails
  // (#447). At this threshold, two runs in the Linux image differ by no pixel, on arm64 and x86_64. Playwright's
  // own threshold of 0.2 passes white turned pale blue. A change of 10 pixels or less still passes.
  expect: {
    toHaveScreenshot: { maxDiffPixels: 10, threshold: 0.05 },
    toMatchSnapshot: { maxDiffPixels: 10, threshold: 0.05 },
  },
  snapshotPathTemplate: "{testDir}/screenshots/{testFilePath}/{arg}-{projectName}{ext}",
  use: {
    baseURL: originFor(ports.web),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The browser in the container reaches this machine's 127.0.0.1 (the server) through the connection.
    connectOptions: BROWSER_SERVER
      ? { wsEndpoint: BROWSER_SERVER, exposeNetwork: "<loopback>" }
      : undefined,
  },
  // Each page is checked in light and dark, and at a phone's width.
  projects: [
    { name: "light", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    { name: "dark", use: { ...devices["Desktop Chrome"], colorScheme: "dark" } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // The standalone server serves .next/static only once it is copied in (the image does the same).
    // First it refuses a build of older code (#431).
    command:
      "node scripts/build.mts --check && cp -R .next/static .next/standalone/.next/ && cp -R public .next/standalone/ && node .next/standalone/server.js",
    port: ports.web,
    wait: { stdout: /(?<kerbscope_web_ready>Ready in )/ },
    env: { PORT: String(ports.web), HOSTNAME: "127.0.0.1", NEXT_TELEMETRY_DISABLED: "1" },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
