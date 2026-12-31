import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";

import { freePort, listen, send, startWeb } from "../own-servers";
import { car } from "../src/lib/reportCard/testing/cars";
import { expectWholeDrawing } from "./drawings";

// One line in the web server's own log when a page or a call to the API breaks (#266), with our own copy of the
// built server, and the API's reference under the message on the page (#355).

const PLATE = /mk15(?:%20|[ +_-])*cli/gi;
const REFERENCE = "4bf92f3577b34da6a3ce929d0e0e4736";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const patient = { timeout: 30_000 };
const POST = { method: "POST", body: "{}" };

const linesOf = (web: { output: () => string }) =>
  web
    .output()
    .split("\n")
    .filter((line) => line.includes("kerbscope-error"))
    .map((line) => JSON.parse(line));

const line = (more: object) => ({
  event: "kerbscope-error",
  status: null,
  ms: null,
  reference: null,
  version: null,
  ...more,
});

/** Runs in the page as a script of ours would, so the browser gives the page as the place of the error. */
const run = (page: Page, content: string) => page.addScriptTag({ content });

const check = async (page: Page, text: string) => {
  await page.getByLabel(/number plate$/).fill(text);
  await page.keyboard.press("Enter");
};

test("each kind of error makes one line, with nothing private in the log or the traces", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "light", "It looks the same in every colour.");
  test.setTimeout(90_000);
  let traces = "";
  const collector = await listen((incoming, reply) => {
    incoming.on("data", (part: Buffer) => (traces += part.toString("latin1")));
    incoming.on("end", () => reply.writeHead(200).end());
  });
  const web = await startWeb({
    API_BASE_URL: `http://127.0.0.1:${await freePort()}`,
    OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}`,
    OTEL_BSP_SCHEDULE_DELAY: "100",
    GIT_COMMIT: "1c6f7bc7",
  });
  const origin = `http://127.0.0.1:${web.port}`;
  const reports: { cookie?: string; body: string | null }[] = [];
  const violations: string[] = [];
  page.on("request", async (request) => {
    if (!request.url().endsWith("/api/page-errors")) return;
    reports.push({ cookie: (await request.allHeaders()).cookie, body: request.postData() });
  });
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) violations.push(message.text());
  });

  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    await context.addCookies([{ name: "car", value: "MK15CLI", url: origin }]);

    await page.goto(`${origin}/about?reg=MK15CLI#MK15CLI`);
    await page.waitForLoadState("networkidle");
    for (let time = 0; time < 5; time++) {
      await run(page, 'setTimeout(() => { throw new Error("MK15 CLI"); })');
      await run(page, 'Promise.reject(new Error("MK15 CLI"))');
    }
    const version = "1c6f7bc7";
    const expected: object[] = [
      line({ kind: "page-error", place: "/about", version }),
      line({ kind: "unhandled-rejection", place: "/about", version }),
    ];
    await expect.poll(() => linesOf(web).length, patient).toBe(2);
    expect(linesOf(web)).toEqual(expect.arrayContaining(expected));

    // An error page of ours caught this one. The API is down, so its other calls make their own line.
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({ json: { ...car(), vehicle: { registrationNumber: "MK15 CLI" } } }),
    );
    await page.goto(`${origin}/`);
    await page.waitForLoadState("networkidle");
    await check(page, "MK15 CLI");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not show this page");
    expected.push(
      line({ kind: "page-error", place: "/", version }),
      line({
        kind: "api-failed",
        place: "/api/v1/vehicles/sample-cars",
        status: 502,
        ms: expect.any(Number),
        version,
      }),
    );
    await expect.poll(() => linesOf(web).length, patient).toBe(4);
    expect(linesOf(web)).toEqual(expect.arrayContaining(expected));

    expect(reports).toHaveLength(3);
    expect(reports.every(({ cookie }) => cookie === undefined)).toBe(true);
    expect(violations).toEqual([]);

    // Made by hand, with a plate everywhere.
    const headers = {
      "content-type": "application/json",
      "user-agent": "MK15CLI",
      referer: "http://example.test/MK15CLI",
      cookie: "a=MK15CLI",
      traceparent: `00-${REFERENCE}-00f067aa0ba902b7-01`,
      tracestate: "car=MK15CLI",
      baggage: "car=MK15CLI",
    };
    const path = "/api/page-errors?reg=MK15CLI";
    const good = { kind: "page-error", page: "/privacy", message: "MK15CLI", stack: "MK15CLI" };
    for (const [body, status] of [
      [JSON.stringify(good), 204],
      [JSON.stringify({ ...good, page: "/MK15CLI" }), 400],
      [JSON.stringify({ ...good, kind: "MK15CLI" }), 400],
      ["MK15CLI", 400],
      ["MK15CLI".repeat(100), 413],
    ] as const)
      expect(await send(web.port, path, { method: "POST", headers, body }), body).toBe(status);
    await expect.poll(() => linesOf(web).length, patient).toBe(5);

    await send(web.port, "/privacy");
    await expect.poll(() => traces, patient).toContain("GET /privacy");
    expect(traces).toContain("/api/page-errors");
    expect(traces.match(PLATE) ?? []).toEqual([]);
    expect(web.output().match(PLATE) ?? []).toEqual([]);
  } finally {
    web.stop();
    collector.server.close();
  }
});

test("with the API down, a failed check makes one line and no more calls", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "light", "It looks the same in every colour.");
  test.setTimeout(60_000);
  const web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${await freePort()}` });
  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    await page.goto(`http://127.0.0.1:${web.port}/`);
    await page.waitForLoadState("networkidle");
    const asked: string[] = [];
    page.on("request", (request) => asked.push(new URL(request.url()).pathname));
    for (let time = 0; time < 3; time++) {
      await check(page, "MK15 CLI");
      await expect(page.getByText(/^We could not check this car just now/)).toBeVisible();
    }
    // Nobody sent a reference, so none shows.
    await expect(page.getByText("Reference:")).toHaveCount(0);
    expect(new Set(asked)).toEqual(new Set(["/api/v1/vehicles/audit"]));
    const audits = linesOf(web).filter(({ place }) => place === "/api/v1/vehicles/audit");
    expect(audits).toEqual([
      line({
        kind: "api-failed",
        place: "/api/v1/vehicles/audit",
        status: 502,
        ms: expect.any(Number),
      }),
    ]);
  } finally {
    web.stop();
  }
});

test("an answer that is cut makes one line, and a person who leaves makes none", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(60_000);
  const left: string[] = [];
  const api = await listen((incoming, reply) => {
    incoming.resume();
    // The check stops halfway. The answer goes on until the person leaves.
    reply.writeHead(200).write("half", () => {
      if (incoming.url?.includes("audit")) setTimeout(() => incoming.socket.destroy(), 100);
    });
    reply.on("close", () => left.push(incoming.url ?? ""));
  });
  const web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}` });
  const origin = `http://127.0.0.1:${web.port}`;
  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    const person = new AbortController();
    const answer = await fetch(`${origin}/api/v1/assistant/stream`, {
      ...POST,
      signal: person.signal,
    });
    await answer.body!.getReader().read();
    person.abort();
    await expect.poll(() => left, patient).toEqual(["/v1/assistant/stream"]);

    const half = await fetch(`${origin}/api/v1/vehicles/audit`, POST);
    await expect(half.text()).rejects.toThrow();
    await expect.poll(() => linesOf(web).length, patient).toBeGreaterThan(0);
    await send(web.port, "/privacy");
    expect(linesOf(web)).toEqual([
      line({
        kind: "api-failed",
        place: "/api/v1/vehicles/audit",
        status: 200,
        ms: expect.any(Number),
      }),
    ]);
  } finally {
    web.stop();
    api.server.close();
  }
});

test("a flood of reports and of failed calls writes only a few lines", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(90_000);
  let count = 0;
  const api = await listen((incoming, reply) => {
    const traceId = (count++).toString(16).padStart(32, "0");
    incoming.resume().on("end", () => reply.writeHead(500).end(JSON.stringify({ traceId })));
  });
  const web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}` });
  const flood = async (
    path: string,
    body: (at: number) => string,
    from: (at: number) => string,
  ) => {
    const calls = Array.from({ length: 200 }, (_, at) => at);
    // A few at the same moment, because this computer refuses hundreds of new connections at once.
    while (calls.length > 0)
      await Promise.all(
        calls.splice(0, 25).map((at) =>
          send(web.port, path, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "sec-fetch-site": "same-origin",
              "x-forwarded-for": from(at),
            },
            body: body(at),
          }),
        ),
      );
  };
  const pages = ["/", "/about", "/guides", "/privacy", "/_not-found"];
  const report = (at: number) =>
    JSON.stringify({
      kind: at % 2 ? "page-error" : "unhandled-rejection",
      page: pages[at % 5],
    });
  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    await flood("/api/page-errors", report, () => "203.0.113.7");
    expect(linesOf(web)).toHaveLength(5);
    await flood("/api/page-errors", report, (at) => `198.51.100.${at}`);
    // Only 10 different reports exist, so nobody can make more lines than that in a minute.
    expect(linesOf(web).length).toBeLessThanOrEqual(10);
    const before = linesOf(web).length;
    await flood(
      "/api/v1/vehicles/audit",
      () => "{}",
      (at) => `198.51.100.${at}`,
    );
    expect(linesOf(web).length - before).toBe(30);
  } finally {
    web.stop();
    api.server.close();
  }
});

// Another port than the page's, so a browser does not call it the same origin.
test("a log that cannot be written stops no page", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(60_000);
  // The API's own errors, because only our line is written for them.
  const api = await listen((_, reply) => void reply.writeHead(500).end("{}"));
  const web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}` });
  try {
    await expect.poll(() => send(web.port, "/privacy").catch(() => 0), patient).toBe(200);
    web.closeOutput();
    const ask = async (path: string, init?: RequestInit) => {
      const signal = AbortSignal.timeout(10_000);
      return (await fetch(`http://127.0.0.1:${web.port}${path}`, { ...init, signal })).status;
    };
    expect(await ask("/api/v1/vehicles/audit", POST)).toBe(500);
    expect(await ask("/api/v1/vehicles/sample-cars")).toBe(500);
    // A server that writes about its own failed write, again and again, answers nobody.
    await new Promise((done) => setTimeout(done, 500));
    expect(await ask("/privacy")).toBe(200);
  } finally {
    web.stop();
    api.server.close();
  }
});

/** Writes how much processor time the server has used, in microseconds, to CPU_FILE, ten times a second. */
const METER = `import { renameSync, writeFileSync } from "node:fs";
setInterval(() => {
  const { user, system } = process.cpuUsage();
  // A write empties the file first, so the figure goes to another file, which then takes the name.
  writeFileSync(process.env.CPU_FILE + ".new", String(user + system));
  renameSync(process.env.CPU_FILE + ".new", process.env.CPU_FILE);
}, 100).unref();`;

test("a log that nobody reads costs no processor time", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(90_000);
  const file = info.outputPath("cpu");
  const web = await startWeb({
    // Nothing answers there, so the proxy writes about each call.
    API_BASE_URL: `http://127.0.0.1:${await freePort()}`,
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(METER)}`,
    CPU_FILE: file,
  });
  const used = async () => Number(await readFile(file, "utf8")) / 1_000_000;
  try {
    await expect.poll(() => send(web.port, "/privacy").catch(() => 0), patient).toBe(200);
    web.closeOutput();
    expect(await send(web.port, "/api/v1/vehicles/sample-cars")).toBe(502);
    expect(await send(web.port, "/privacy")).toBe(200);
    const before = await used();
    await new Promise((done) => setTimeout(done, 10_000));
    expect((await used()) - before).toBeLessThan(1);
    // A server that has stopped uses no processor time either.
    expect(await send(web.port, "/privacy")).toBe(200);
  } finally {
    web.stop();
  }
});

test("our own server stops with its test, also in the middle of an answer", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(60_000);
  const api = await listen((_, reply) => void reply.writeHead(200).write("{"));
  // Another process has the server, and is stopped with no chance to tidy up.
  const owner = spawn("node", [
    "--input-type=module",
    "-e",
    `import { startWeb } from "./own-servers.ts";
     const web = await startWeb({ API_BASE_URL: "http://127.0.0.1:${api.port}" });
     process.stdout.write(String(web.port));`,
  ]);
  try {
    const port = await new Promise<number>((done) =>
      owner.stdout.once("data", (part) => done(Number(part))),
    );
    await expect.poll(() => send(port, "/privacy").catch(() => 0), patient).toBe(200);
    // This answer stays open.
    const held = send(port, "/api/v1/vehicles/audit", POST).catch(() => 0);
    await new Promise((done) => setTimeout(done, 300));
    owner.kill("SIGKILL");
    await expect.poll(() => send(port, "/privacy").catch(() => 0), patient).toBe(0);
    await held;
  } finally {
    owner.kill("SIGKILL");
    api.server.close();
  }
});

test("another website cannot send a report", async ({ page }, info) => {
  test.skip(info.project.name !== "light", "It looks the same in every colour.");
  test.setTimeout(60_000);
  const web = await startWeb();
  const other = await listen((_, reply) =>
    reply.writeHead(200, { "content-type": "text/html" }).end("<title>x</title>"),
  );
  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    await page.goto(`http://127.0.0.1:${other.port}/`);
    await page.evaluate(async (address) => {
      const body = '{"kind":"page-error","page":"/"}';
      for (const type of ["application/json", "text/plain"])
        for (const mode of ["cors", "no-cors"] as const)
          await fetch(address, {
            method: "POST",
            mode,
            headers: { "content-type": type },
            body,
          }).catch(() => {});
      navigator.sendBeacon(address, body);
    }, `http://127.0.0.1:${web.port}/api/page-errors`);
    await send(web.port, "/privacy");
    expect(linesOf(web)).toEqual([]);
  } finally {
    web.stop();
    other.server.close();
  }
});

test.describe("the reference under a message", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/v1/vehicles/sample-cars", (route) =>
      route.fulfill({ json: { plates: [] } }),
    );
    for (const path of ["vehicles/audit", "assistant/stream"])
      await page.route(`**/api/v1/${path}`, (route) =>
        route.fulfill({
          status: 500,
          contentType: "application/problem+json",
          body: JSON.stringify({
            title: "Something went wrong",
            status: 500,
            detail: "Kerbscope could not do that just now. Try again in a few minutes.",
            traceId: REFERENCE,
          }),
        }),
      );
    await page.goto("/");
    await page.waitForLoadState("networkidle");
  });

  const errorBox = (page: Page) =>
    page.locator("div", { has: page.locator("> div > [data-drawing]") });

  async function look(page: Page, picture: string, around: Locator) {
    await expect(page.getByText(REFERENCE)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations).toEqual([]);
    await expect(around).toHaveScreenshot(picture, { maxDiffPixelRatio: 0.01 });
    for (const width of [320, 360, 390, 768, 1440])
      for (const size of ["100%", "200%"]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate((fontSize) => {
          document.documentElement.style.fontSize = fontSize;
        }, size);
        await fits(page, `${width} px at ${size}`);
      }
  }

  async function fits(page: Page, at: string) {
    const frame = (await errorBox(page).boundingBox())!;
    const picture = await expectWholeDrawing(page.locator("[data-drawing]"), 6, at);

    const copy = (await page.getByRole("button", { name: "Copy the reference" }).boundingBox())!;
    const again = page.getByRole("button", { name: "Try again" });
    for (const target of [copy, (await again.boundingBox())!]) {
      expect(Math.min(target.width, target.height), at).toBeGreaterThanOrEqual(44);
      expect(target.x + target.width, at).toBeLessThanOrEqual(frame.x + frame.width);
    }
    const value = (await page.getByText(REFERENCE).boundingBox())!;
    expect(value.x + value.width, at).toBeLessThanOrEqual(copy.x);
    // The word stays in one piece.
    const word = page.getByText("Reference", { exact: true });
    expect(await word.evaluate((el) => el.getClientRects().length), at).toBe(1);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      at,
    ).toBeLessThanOrEqual(0);

    // Beside the words, the picture adds no height: they have only the box's own space around them.
    if (picture.width < frame.width - 2) {
      const words = (await page.locator("[data-drawing] + div").boundingBox())!;
      const inner = await page
        .locator("[data-drawing] + div")
        .evaluate((el) => el.lastElementChild!.getBoundingClientRect().bottom);
      expect(words.y + words.height - inner, at).toBeLessThanOrEqual(50);
    } else expect(picture.width, at).toBeGreaterThan(frame.width - 3);
  }

  test("a car check", async ({ page }) => {
    await check(page, "YP17 KRI");
    await look(page, "car-check.png", page.getByRole("main").locator("> div").first());
  });

  test("a question", async ({ page }) => {
    await check(page, "Can I get my money back?");
    await look(page, "question.png", page.getByRole("article", { name: "Answer" }));
  });

  test("a car check in a conversation, and forced colours", async ({ page }) => {
    await check(page, "Can I get my money back?");
    await expect(page.getByText(REFERENCE)).toBeVisible();
    await check(page, "YP17 KRI");
    await expect(page.getByText(REFERENCE)).toHaveCount(2);
    const card = page.getByRole("main").locator("[data-drawing]").last();
    await expect(card).toBeInViewport();
    await page.emulateMedia({ forcedColors: "active" });
    const again = page.getByRole("button", { name: "Try again" }).last();
    await expect(again).toHaveCSS("border-top-style", "solid");
    // The box still has an edge, and the drawing still shows.
    await expect(errorBox(page).last()).toHaveCSS("border-top-style", "solid");
    await expect(card.locator("svg:visible")).toHaveCount(1);
  });
});
