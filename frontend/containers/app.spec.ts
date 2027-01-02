import { expect, type Page, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

import { compose, composeWithin, PROJECT } from "./compose";

async function check(page: Page, plate: string) {
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
}

test("the pages, the API and the database work together", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await check(page, "YP17 KRI");
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();

  await page.getByLabel(/number plate$/).fill("Can I rely on it?");
  await page.getByLabel(/number plate$/).press("Enter");
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  const saved = page.waitForResponse(
    (response) => response.url().endsWith("/api/v1/assistant/ratings") && response.status() === 204,
  );
  await page.getByRole("article", { name: "Answer" }).getByRole("button", { name: "No" }).click();
  const { id } = (await saved).request().postDataJSON() as { id: string };
  expect(id).toMatch(/^[0-9a-f-]{36}$/);

  const row = compose(
    ...["exec", "-T", "db", "psql", "-U", "kerbscope", "-d", "kerbscope", "-tA", "-c"],
    `SELECT topic, is_helpful FROM answer_ratings WHERE id = '${id}'`,
  );
  expect(row.trim()).toBe("mot-history-analyst|f");
});

test("the API runs without root rights and cannot change its own files", () => {
  const inApi = (script: string) => compose("exec", "-T", "api", "bash", "-c", script).trim();
  expect(inApi("id -u")).not.toBe("0");
  expect(inApi("touch /app/new-file 2>&1 || true")).toContain("Read-only file system");
});

test("outside testing, the API does not start without keys", () => {
  // Made-up cars are only for our own testing (#314), so a live server with no key must stop.
  // A server that starts after all would run for ever, so the call has a time limit.
  const name = `${PROJECT}-refusal`;
  const production = ["-e", "ASPNETCORE_ENVIRONMENT=Production"];
  let output = "";
  try {
    composeWithin(20_000, "run", "--rm", "--name", name, "--no-deps", ...production, "api");
  } catch (error) {
    output = String((error as { stderr?: string }).stderr) + (error as { stdout?: string }).stdout;
  } finally {
    // Stopping the command leaves its container running.
    execFileSync("docker", ["rm", "--force", name], { stdio: "ignore" });
  }
  expect(output).toContain("Kerbscope has no key for DVLA or DVSA");
});

test("outside testing, the image makes the tables, with no key but the database's", () => {
  // The release step (#256): the same image, with no web server and no DVLA, DVSA or AI key. The database
  // is a new one that no server has started on, so only this command can have made its tables.
  const sql = (database: string, statement: string) =>
    compose("exec", "-T", "db", "psql", "-U", "kerbscope", "-d", database, "-tA", "-c", statement);
  sql("kerbscope", "CREATE DATABASE release_step");
  try {
    const output = composeWithin(
      60_000,
      ...["run", "--rm", "--no-deps", "-e", "ASPNETCORE_ENVIRONMENT=Production"],
      ...[
        "-e",
        "ConnectionStrings__kerbscope=Host=db;Database=release_step;Username=kerbscope;Password=local-only",
      ],
      ...["api", "migrate"],
    );
    expect(output).toContain("Kerbscope's tables are ready.");
    const tables = sql(
      "release_step",
      "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'",
    );
    expect(tables.trim()).toBe("13");
  } finally {
    sql("kerbscope", "DROP DATABASE release_step");
  }
});

// Last, because it stops the API.
test("with the API stopped, the page says that it could not check the car", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  compose("stop", "api");
  try {
    await check(page, "YP17 KRI");
    await expect(
      page.getByText("We could not check this car just now. Try again in a few minutes."),
    ).toBeVisible();
  } finally {
    compose("start", "api");
  }
});
