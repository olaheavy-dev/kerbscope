import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Route, test } from "@playwright/test";

import { loadPicturesBelow } from "./late-pictures";

// The example under the chat (#375). The chat stays first, and the example never gets in its way.

// No backend runs here, so answer for it, as the live site does: there are no made-up cars.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

const section = (page: Page) => page.getByRole("region", { name: "Follow one fault" });
const box = (page: Page) => page.getByLabel(/number plate$/);
const car = (page: Page) => page.getByRole("img", { name: /^An example car/ });
const line = (page: Page) => page.locator("svg[data-fault-line]");

async function setText(page: Page, size: "100%" | "200%") {
  await page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);
}

/** The line is drawn again after a change of size, on a later frame. */
const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      ),
  );

for (const [width, height] of [
  [360, 640],
  [390, 844],
  [1280, 720],
  [1440, 900],
] as const) {
  test(`the box and its buttons are in view without a scroll at ${width} x ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(box(page)).toBeInViewport({ ratio: 1 });
    for (const name of [
      "Go",
      "Garage quote",
      "Finance offer",
      "Your rights",
      "Write a letter",
      "Show me around",
    ])
      await expect(page.getByRole("main").getByRole("button", { name })).toBeInViewport({
        ratio: 1,
      });
  });
}

/** Each piece of the line, and how far its ends are from the edges that they must meet. */
async function lineGaps(page: Page) {
  return page.evaluate(() => {
    const svg = document.querySelector("svg[data-fault-line]")!;
    const root = svg.closest("main")!;
    const edge = (name: string) =>
      root.querySelector(`[data-line="${name}"]`)!.getBoundingClientRect();
    const paths = [...svg.querySelectorAll("path")];
    if (paths.length === 0) return null;
    const joins = [
      ["car", "slip"],
      ["slip", "advisory"],
      ["advisory", "question"],
      ["question", "band"],
      ["band", "checked"],
    ] as const;
    return paths.map((path, index) => {
      const matrix = path.getScreenCTM()!;
      const start = path.getPointAtLength(0).matrixTransform(matrix);
      const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(matrix);
      const [from, to] = joins[index]!.map(edge) as [DOMRect, DOMRect];
      const inside = (x: number, card: DOMRect) => x > card.left && x < card.right;
      return {
        piece: joins[index]!.join(" to "),
        start: start.y - (joins[index]![0] === "band" ? from.top : from.bottom),
        end: end.y - to.top,
        isOnCard: inside(end.x, to),
      };
    });
  });
}

/** False when there is no line. */
async function expectLineOnCards(page: Page, where: string) {
  const gaps = await lineGaps(page);
  for (const { piece, start, end, isOnCard } of gaps ?? []) {
    expect.soft(Math.abs(start), `${where}: ${piece} starts`).toBeLessThan(0.6);
    expect.soft(Math.abs(end), `${where}: ${piece} ends`).toBeLessThan(0.6);
    expect.soft(isOnCard, `${where}: ${piece} is on its card`).toBe(true);
  }
  return gaps !== null;
}

/** Words that the line passes over. Cards that lie on top of it hide it there. */
const wordsUnderLine = (page: Page) =>
  page.evaluate(() => {
    const svg = document.querySelector("svg[data-fault-line]")!;
    const root = svg.closest("main")!;
    const range = document.createRange();
    const words: { text: string; box: DOMRect; isOnTop: boolean }[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { parentElement, textContent } = walker.currentNode;
      if (!textContent?.trim() || parentElement!.closest(".sr-only, [aria-hidden=true]")) continue;
      range.selectNodeContents(walker.currentNode);
      const isOnTop = Boolean(parentElement!.closest("li, [data-line=slip], [data-line=question]"));
      for (const box of range.getClientRects()) words.push({ text: textContent, box, isOnTop });
    }
    const hit = new Set<string>();
    for (const path of svg.querySelectorAll("path")) {
      const matrix = path.getScreenCTM()!;
      for (let at = 0; at <= path.getTotalLength(); at += 2) {
        const { x, y } = path.getPointAtLength(at).matrixTransform(matrix);
        for (const { text, box, isOnTop } of words)
          if (!isOnTop && x > box.left - 1 && x < box.right + 1 && y > box.top && y < box.bottom)
            hit.add(text);
      }
    }
    return [...hit];
  });

test("the line meets every card exactly at every width, or is not there", async ({ page }) => {
  test.setTimeout(180_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
  const widths = [360, 375, 390, 412, 430, 480, 540, 600, 639, 640, 700, 768, 820, 912, 1023];
  widths.push(1024, 1100, 1180, 1280, 1366, 1440, 1536, 1680, 1920);
  const hidden: string[] = [];
  for (const size of ["100%", "200%"] as const) {
    await setText(page, size);
    for (const width of widths) {
      const where = `${width} px at ${size}`;
      await page.setViewportSize({ width, height: 900 });
      await settle(page);
      if (!(await expectLineOnCards(page, where))) hidden.push(where);
      expect(await wordsUnderLine(page), where).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        where,
      ).toBeLessThanOrEqual(0);
    }
  }
  // At the normal size it is always there.
  expect(hidden.filter((where) => where.endsWith("100%"))).toEqual([]);
});

// A window that is taller than the page has empty space in it, so cards can move while the page keeps its size.
for (const [width, height] of [
  [390, 844],
  [820, 2400],
  [1440, 900],
  [1440, 2560],
] as const) {
  test(`the line follows the cards when they move at ${width} x ${height}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height });
    const hold = async (url: string, answer: (route: Route) => Promise<void>) => {
      let release = () => {};
      const released = new Promise<void>((resolve) => (release = resolve));
      await page.route(url, async (route) => {
        await released;
        await answer(route);
      });
      return release;
    };
    const sendFonts = await hold("**/*.woff2", (route) => route.continue());
    const sendNotice = await hold("**/api/v1/vehicles/sample-cars", (route) =>
      route.fulfill({ json: { plates: ["YP17 KRI"] } }),
    );
    await page.goto("/", { waitUntil: "commit" });
    await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
    const slipTop = () =>
      page.evaluate(
        () =>
          document.querySelector("[data-line=slip]")!.getBoundingClientRect().top + window.scrollY,
      );

    const error = page.getByRole("alert").filter({ hasText: "Enter a number plate" });
    const moves: [name: string, move: () => Promise<unknown>, isSure: boolean][] = [
      [
        "a late font",
        async () => {
          sendFonts();
          await page.evaluate(() => document.fonts.ready);
        },
        false,
      ],
      [
        "the notice",
        async () => {
          sendNotice();
          await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
        },
        true,
      ],
      [
        "the error",
        async () => {
          await page.getByRole("main").getByRole("button", { name: "Go" }).click();
          await expect(error).toBeVisible();
        },
        true,
      ],
      [
        "the error goes",
        async () => {
          await box(page).fill("a");
          await expect(error).toBeHidden();
        },
        true,
      ],
      ["a taller window", () => page.setViewportSize({ width, height: height + 300 }), false],
      ["a lower window", () => page.setViewportSize({ width, height: height - 200 }), false],
      ["very large text", () => setText(page, "200%"), true],
      ["normal text", () => setText(page, "100%"), true],
    ];
    for (const [name, move, isSure] of moves) {
      const before = await slipTop();
      await move();
      await settle(page);
      if (isSure) expect(await slipTop(), `${name} moves the cards`).not.toBe(before);
      const isDrawn = await expectLineOnCards(page, name);
      if (name !== "very large text") expect(isDrawn, `${name}: there is a line`).toBe(true);
    }
  });
}

test("all of the line is there at the end of the page, in any window", async ({ page }) => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
    [820, 2400],
    [1440, 2560],
    [2160, 3840],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    for (const piece of await line(page).locator("g").all())
      await expect(piece, `${width} x ${height}`).toHaveCSS("opacity", "1");
  }
});

test("a taller window shows more of the line without a scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/");
  await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
  const question = line(page).locator("g").nth(2);
  await expect(question).toHaveCSS("opacity", "0");
  await page.setViewportSize({ width: 1440, height: 1300 });
  await expect(question).toHaveCSS("opacity", "1");
});

test("the example's grade is marked when a person chooses their own colours", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Playwright cannot set forced colours in WebKit.");
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const grade = (name: string) => section(page).getByRole("listitem").filter({ hasText: name });
  await expect(grade("Advisory")).toHaveCSS("border-top-width", "2px");
  await expect(grade("Advisory")).toHaveCSS("border-top-style", "solid");
  for (const name of ["Minor", "Major", "Dangerous"])
    await expect(grade(name)).toHaveCSS("border-top-width", "0px");
});

for (const width of [360, 390, 1440]) {
  test(`with text at 200% at ${width} px, the box and the buttons stay usable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await setText(page, "200%");
    const plate = (await box(page).boundingBox())!;
    expect(plate.width, "room to type a number plate").toBeGreaterThan(200);
    const parts = await page
      .getByRole("main")
      .getByRole("button")
      .evaluateAll((buttons) =>
        buttons.map((button) => {
          const { left, right, top, bottom } = button.getBoundingClientRect();
          return { left, right, top, bottom, isCut: button.scrollWidth > button.clientWidth + 1 };
        }),
      );
    expect(parts).toHaveLength(6);
    for (const [index, one] of parts.entries()) {
      expect(one.right).toBeLessThanOrEqual(width);
      expect(one.isCut).toBe(false);
      for (const other of parts.slice(index + 1)) {
        const overlaps =
          one.left < other.right &&
          other.left < one.right &&
          one.top < other.bottom &&
          other.top < one.bottom;
        expect(overlaps).toBe(false);
      }
    }
    // The hint is whole, or it is not there.
    const isHintCut = await box(page).evaluate((input) => {
      const hint = [...input.parentElement!.querySelectorAll("span span")].find(
        (span) => (span as HTMLElement).offsetWidth > 0,
      )!;
      const words = document.createRange();
      words.selectNodeContents(hint);
      const inner = words.getBoundingClientRect();
      const outer = input.parentElement!.getBoundingClientRect();
      return inner.right > outer.right || inner.top < outer.top || inner.bottom > outer.bottom;
    });
    expect(isHintCut).toBe(false);
  });
}

test("the hint stays on one line on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const rows = await box(page).evaluate((input) => {
    const hint = [...input.parentElement!.querySelectorAll("span span")].find(
      (span) => (span as HTMLElement).offsetWidth > 0,
    )!;
    const words = document.createRange();
    words.selectNodeContents(hint);
    return new Set([...words.getClientRects()].map((row) => Math.round(row.top))).size;
  });
  expect(rows).toBe(1);
});

test("the pictures go when a chat starts, and the person goes on from the new answer", async ({
  page,
}) => {
  await page.goto("/");
  await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
  await section(page).getByText("Not checked").scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
  // The link in the footer opens a card in the chat from the bottom of the page.
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Garage quote" });
  await link.focus();
  await page.keyboard.press("Enter");
  const turn = page.getByTestId("chat-turn");
  await expect(turn).toBeInViewport();
  await expect(section(page)).toHaveCount(0);
  await expect(car(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  const top = (await turn.boundingBox())!.y;
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(200);

  await page.getByRole("button", { name: "Start again" }).click();
  await expect(section(page)).toBeVisible();
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("a person who types a question keeps the box", async ({ page }) => {
  await page.route("**/api/v1/assistant/stream", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await box(page).fill("Is this car any good?");
  await box(page).press("Enter");
  await expect(page.getByTestId("chat-turn")).toBeInViewport();
  await expect(section(page)).toHaveCount(0);
  await expect(page.getByRole("textbox")).toBeFocused();
});

test("the chat works before the picture arrives, and without it", async ({ page }) => {
  let refuse = () => {};
  const refused = new Promise<void>((resolve) => (refuse = resolve));
  await page.route("**/_next/image**", async (route) => {
    await refused;
    await route.abort();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByRole("main").getByRole("button", { name: "Go" })).toBeEnabled();
  await box(page).fill("YP17 KRI");
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeEnabled();

  refuse();
  await expect(car(page)).toHaveCount(0);
  await expect(section(page).getByRole("heading", { name: "Follow one fault" })).toBeVisible();
  // No label on an empty space, and the line starts at the tester's words.
  await expect(page.getByText("Example", { exact: true })).toHaveCount(1);
  await expect(line(page).locator("path")).toHaveCount(4);
  await expect(box(page)).toHaveValue("YP17 KRI");
});

test("nothing new is asked for before the chat is ready, and the picture waits for its turn", async ({
  page,
}) => {
  await page.goto("/");
  await expect(car(page)).toHaveJSProperty("complete", true);
  expect(await page.locator("link[rel=preload][as=image]").count()).toBe(0);
  await expect(car(page)).toHaveAttribute("fetchpriority", "low");
  // Two pictures on the page. Every icon is part of the page itself. The second is far down, by the price.
  await expect(page.locator("img")).toHaveCount(2);
  await expect(page.locator("#pricing img")).toHaveAttribute("loading", "lazy");
});

test("the line appears as a person reads, and stands still when movement is off", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
  const pieces = line(page).locator("g");
  await expect(pieces.last()).toHaveCSS("opacity", "0");
  await expect(pieces.last()).toHaveCSS("transition-duration", "0.4s");
  // The words never wait for the movement.
  await expect(section(page).getByText("Not checked")).toHaveCSS("opacity", "1");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  for (const piece of await pieces.all()) await expect(piece).toHaveCSS("opacity", "1");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
  await expect(pieces.last()).toHaveCSS("opacity", "1");
  await expect(pieces.last()).toHaveCSS("transition-property", "none");
});

for (const width of [390, 1440]) {
  for (const size of ["100%", "200%"] as const) {
    test(`axe finds nothing at ${width} px with text at ${size}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await setText(page, size);
      await expect(line(page)).toHaveCount(1);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
    });
  }
}

for (const width of [360, 768, 1440]) {
  test(`the whole page at ${width} px looks as approved`, async ({ page }, testInfo) => {
    // The phone project is for touch. These pictures have their own widths.
    test.skip(testInfo.project.name === "mobile");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(car(page)).toHaveJSProperty("complete", true);
    await expect(line(page)).toHaveAttribute("data-fault-line", "drawn");
    await loadPicturesBelow(page);
    await expect(page).toHaveScreenshot(`page-${width}.png`, {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });
}

test("the page with very large text on a phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await setText(page, "200%");
  await loadPicturesBelow(page);
  await settle(page);
  await expect(page).toHaveScreenshot("page-large-text.png", {
    fullPage: true,
    maxDiffPixelRatio: 0.01,
  });
});
