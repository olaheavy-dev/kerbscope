import { expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

import { freePort, startWeb } from "../own-servers";

// A car check that breaks in the real API: its address for DVLA is no address. The
// person, our web server's log and the API's log all have the same reference (#266, #355).

async function startApi() {
  const port = await freePort();
  let output = "";
  const api = spawn(
    "dotnet",
    ["../backend/src/Kerbscope.Api/bin/Release/net11.0/Kerbscope.Api.dll"],
    {
      // None of this computer's settings, as in playwright.journeys.config.ts.
      env: {
        NODE_ENV: "test",
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        ...(process.env.DOTNET_ROOT ? { DOTNET_ROOT: process.env.DOTNET_ROOT } : {}),
        ASPNETCORE_ENVIRONMENT: "Testing",
        ASPNETCORE_URLS: `http://127.0.0.1:${port}`,
        DvlaVes__ApiKey: "made-up-for-this-test",
        DvlaVes__BaseUrl: "no address",
        // With a key, the API reads DVSA's recall file. Nothing listens here, so no call leaves this computer.
        HTTPS_PROXY: "http://127.0.0.1:1",
      },
    },
  );
  api.stdout.on("data", (part) => (output += part));
  api.stderr.on("data", (part) => (output += part));
  return { port, output: () => output, stop: () => api.kill() };
}

test("a check that breaks shows the reference that is in both logs", async ({ page }) => {
  test.setTimeout(90_000);
  const patient = { timeout: 45_000 };
  const api = await startApi();
  const web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}` });
  try {
    await expect.poll(api.output, patient).toContain("Now listening on");
    await expect.poll(web.output, patient).toContain("Ready in");
    const address = randomBytes(2).toString("hex");
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `2001:db8:${address}::1` });

    const seen: string[] = [];
    await page.goto(`http://127.0.0.1:${web.port}/`);
    await page.waitForLoadState("networkidle");
    for (const [text, message, place] of [
      ["YP17 KRI", /^We could not check this car just now/, "/v1/vehicles/audit"],
      [
        "What did this car YP17KRI fail on?",
        /^We could not check this car just now/,
        "/v1/vehicles/audit",
      ],
    ] as const) {
      await page.getByLabel(/number plate$/).fill(text);
      await page.keyboard.press("Enter");
      await expect(page.getByText(message)).toBeVisible();
      const reference = page.getByText(/^[0-9a-f]{32}$/);
      if (seen.length > 0) await expect(reference).not.toHaveText(seen[0]!);
      const value = (await reference.textContent())!;
      seen.push(value);

      await expect
        .poll(() =>
          web
            .output()
            .split("\n")
            .filter((line) => line.includes(value)),
        )
        .toHaveLength(1);
      const line = web
        .output()
        .split("\n")
        .find((each) => each.includes(value))!;
      expect(JSON.parse(line)).toEqual({
        event: "kerbscope-error",
        kind: "api-failed",
        place: `/api${place}`,
        status: 500,
        ms: expect.any(Number),
        reference: value,
        version: null,
      });
      await expect.poll(api.output).toContain(`Unexpected error ${value} at `);
      expect(api.output().split(value)[1]).toContain(place);
    }
    expect(`${web.output()}${api.output()}`).not.toMatch(/YP17 ?KRI/i);
  } finally {
    web.stop();
    api.stop();
  }
});
