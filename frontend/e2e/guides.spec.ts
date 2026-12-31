import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const LIST = "/guides";
const GUIDE = "/guides/what-each-mot-result-means";
const OTHER_GUIDES = {
  history: "/guides/how-to-read-a-used-cars-mot-history",
  viewing: "/guides/what-to-check-when-you-view-a-used-car",
  return: "/guides/can-i-return-a-faulty-car",
  bill: "/guides/is-my-garage-bill-right",
};
const WIDTHS = [360, 390, 640, 768, 1024, 1080, 1440, 1920];

// No backend runs here, so answer for it.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

const setText = (page: Page, size: string) =>
  page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);

/** What ends past the right edge. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const past = [...document.querySelectorAll("body *")].filter(
      (element) => element.getBoundingClientRect().right > width + 0.5,
    );
    const scrolls = document.documentElement.scrollWidth > width;
    return [
      ...past.map((element) => element.outerHTML.slice(0, 120)),
      ...(scrolls ? ["page"] : []),
    ];
  });

for (const path of [LIST, GUIDE, ...Object.values(OTHER_GUIDES)]) {
  test(`${path} fits every width, with large text too`, async ({ page }) => {
    await page.goto(path);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const size of ["100%", "200%"]) {
        await setText(page, size);
        expect(await tooWide(page), `${width} px at ${size}`).toEqual([]);
      }
      await setText(page, "");
      const header = (await page.getByRole("banner").boundingBox())!;
      expect(header.height, `one row in the header at ${width} px`).toBeLessThan(72);
    }
  });

  test(`${path} has targets of 44 px, and links in a sentence that do not lie over each other`, async ({
    page,
  }) => {
    await page.goto(path);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const found = await page.locator("main").evaluate((main) => {
        const shown = [...main.querySelectorAll<HTMLElement>("a, button")].filter((element) =>
          element.checkVisibility(),
        );
        // A link inside a sentence can take more than one line, and each line is a box of its own.
        const isInSentence = (element: Element) =>
          element.tagName === "A" && getComputedStyle(element).display === "inline";
        // The link of a card on the list covers the whole card.
        const isCard = (element: Element) =>
          getComputedStyle(element, "::after").position === "absolute";
        const small = shown
          .filter((element) => !isInSentence(element))
          .filter((element) => element.getBoundingClientRect().height < 44);
        const lines = shown
          .filter((element) => isInSentence(element) && !isCard(element))
          .flatMap((element) => [...element.getClientRects()].map((box) => ({ element, box })));
        const over = lines.filter(({ element, box }) =>
          lines.some(
            (other) =>
              other.element !== element &&
              box.left < other.box.right - 1 &&
              other.box.left < box.right - 1 &&
              box.top < other.box.bottom - 1 &&
              other.box.top < box.bottom - 1,
          ),
        );
        return {
          small: small.map((element) => element.textContent),
          low: lines.filter(({ box }) => box.height < 24).map(({ element }) => element.textContent),
          over: over.map(({ element }) => element.textContent),
        };
      });
      expect(found.small, `${width} px`).toEqual([]);
      expect(found.low, `${width} px`).toEqual([]);
      expect(found.over, `${width} px`).toEqual([]);
    }
  });
}

test("the header leads to the list, the card to the guide, and back", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Guides" })
    .click();
  await expect(page).toHaveURL(LIST);
  // Anywhere on the card, not only on its title.
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(5);
  const card = (await cards.filter({ hasText: "What each MOT result means" }).boundingBox())!;
  await page.mouse.click(card.x + card.width / 2, card.y + card.height - 12);
  await expect(page).toHaveURL(GUIDE);
  await expect(page).toHaveTitle("What each MOT result means | Kerbscope");
  await page.getByRole("link", { name: "All guides" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Guides for car buyers and owners",
  );
});

test("the contents list stays in view on a wide screen and is not on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(GUIDE);
  const contents = page.getByRole("navigation", { name: "On this page" });
  await contents.getByRole("link", { name: "The same part, at different levels" }).click();
  await expect(
    page.getByRole("heading", { name: "The same part, at different levels" }),
  ).toBeInViewport();
  await expect(contents).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(contents).toBeHidden();
});

// An entry of two lines stood closer to the next one than an entry of one line (#293, at 1280 px).
for (const path of [GUIDE, ...Object.values(OTHER_GUIDES)]) {
  test(`${path} has one space between the entries of its contents list`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(path);
    const links = page.getByRole("navigation", { name: "On this page" }).getByRole("link");
    const entries = await links.evaluateAll((all) =>
      all.map((link) => {
        const words = document.createRange();
        words.selectNodeContents(link);
        const { top, bottom } = words.getBoundingClientRect();
        return { top, bottom, height: link.getBoundingClientRect().height };
      }),
    );
    const spaces = entries.slice(1).map(({ top }, index) => top - entries[index]!.bottom);
    expect(Math.max(...spaces) - Math.min(...spaces)).toBeLessThan(1);
    expect(Math.min(...entries.map(({ height }) => height))).toBeGreaterThanOrEqual(44);
  });
}

test("the end of the guide leads to the home page", async ({ page }) => {
  await page.goto(GUIDE);
  const link = page.getByRole("main").getByRole("link", { name: "Check a car" });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByLabel(/number plate$/)).toBeVisible();
});

test("each stop under the drawing of the car leads to its part, on a phone too", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(OTHER_GUIDES.viewing);
  for (const name of ["Before you go", "At the car", "On the drive", "Before you pay"]) {
    await page.getByRole("figure").getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name, level: 2 })).toBeInViewport();
  }
});

for (const path of [OTHER_GUIDES.history, OTHER_GUIDES.viewing]) {
  test(`${path} leads to the car check on the home page`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("article").getByRole("link", { name: "Check a car" }).click();
    await expect(page.getByLabel(/number plate$/)).toBeVisible();
    await expect(page).toHaveURL("/");
  });
}

for (const [path, button, card] of [
  [OTHER_GUIDES.return, "Open the rights check", "Your rights"],
  [OTHER_GUIDES.bill, "Open the quote check", "Garage quote"],
] as const) {
  test(`"${button}" opens the empty card in the chat`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("link", { name: button }).click();
    await expect(page.getByRole("article", { name: card, exact: true })).toBeInViewport();
    await expect(page).toHaveURL(/\/chat$/);
    await page.goBack();
    await expect(page.getByRole("link", { name: button })).toBeInViewport();
  });
}

for (const [name, path] of [
  ["list", LIST],
  ["guide", GUIDE],
  ...Object.entries(OTHER_GUIDES),
] as const) {
  for (const width of [390, 768, 1440]) {
    test(`the ${name} at ${width} px looks as approved`, async ({ page }, testInfo) => {
      // The phone project is for touch. These pictures have their own widths.
      test.skip(testInfo.project.name === "mobile" || testInfo.project.name === "iphone");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
      await expect(page).toHaveScreenshot(`${name}-${width}.png`, {
        fullPage: true,
      });
    });
  }
}

for (const width of [390, 768, 1440]) {
  test(`the short answer at ${width} px, with its detail closed and open`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(GUIDE);
    const box = page.getByRole("region", { name: "Short answer" });
    await expect(box).toHaveScreenshot(`short-answer-${width}.png`);

    const detail = page.locator("[popover]", { hasText: "Only if the car is roadworthy" });
    await expect(detail).toBeHidden();
    await box.getByRole("button", { name: "About driving with a Major fault" }).click();
    await expect(detail).toBeVisible();
    // It covers neither warning, and stays on the screen.
    const at = (await detail.boundingBox())!;
    for (const row of await box.getByRole("listitem").all()) {
      const { y, height } = (await row.boundingBox())!;
      expect(at.y >= y + height || at.y + at.height <= y).toBe(true);
    }
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    const around = (await box.boundingBox())!;
    await expect(page).toHaveScreenshot(`short-answer-open-${width}.png`, {
      clip: { x: 0, y: around.y - 16, width, height: around.height + 120 },
    });

    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await box.getByRole("link", { name: "check if you can drive" }).click();
    await expect(
      page.getByRole("heading", { name: "Can you drive after a fail?" }),
    ).toBeInViewport();
  });
}

// The scale and the line length of #427, which e2e/spacing.spec.ts holds the rest of the site to.
for (const [name, path] of Object.entries({ results: GUIDE, ...OTHER_GUIDES })) {
  test(`${name}: even padding, readable lines and balanced headings`, async ({ page }) => {
    for (const [width, padding] of [
      [390, 16],
      [1440, 24],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const found = await page.getByRole("article").evaluate((article) => {
        const boxes = [...article.querySelectorAll("section, figure, div")].filter((box) => {
          // The detail behind an info button is closed.
          if (!box.checkVisibility()) return false;
          const { borderTopWidth, borderTopLeftRadius } = getComputedStyle(box);
          const isBand = box.tagName === "SECTION" && parseFloat(borderTopLeftRadius) > 0;
          const isCard = parseFloat(borderTopWidth) > 0 && parseFloat(borderTopLeftRadius) > 0;
          return isBand || (isCard && !box.parentElement!.closest("figure"));
        });
        // 700 px, or the 68 characters of the site's text, which are a little more than that in Safari.
        const line = article.appendChild(document.createElement("div"));
        line.style.width = "68ch";
        const longest = Math.max(700, line.getBoundingClientRect().width + 1);
        line.remove();
        return {
          paddings: boxes.map((box) => {
            const style = getComputedStyle(box);
            return [style.paddingLeft, style.paddingTop].map(parseFloat).join(" ");
          }),
          long: [...article.querySelectorAll("p, li, p span, li span")]
            .filter((text) => {
              // The lines, not the box, which can be wider. A row of an icon and its words is no line.
              const isInline = (part: Element) => /^inline/.test(getComputedStyle(part).display);
              if (/flex|grid|inline/.test(getComputedStyle(text).display)) return false;
              if (![...text.children].every(isInline)) return false;
              const lines = document.createRange();
              lines.selectNodeContents(text);
              return (
                text.closest("figure") === null && lines.getBoundingClientRect().width > longest
              );
            })
            .map((text) => text.textContent.slice(0, 60)),
          uneven: [...article.querySelectorAll("h1, h2, h3")]
            .filter((heading) => getComputedStyle(heading).textWrap !== "balance")
            .map((heading) => heading.textContent),
        };
      });
      expect(found.paddings.length).toBeGreaterThan(3);
      expect([...new Set(found.paddings)], `${width} px`).toEqual([`${padding} ${padding}`]);
      expect(found.long, `${width} px`).toEqual([]);
      expect(found.uneven, `${width} px`).toEqual([]);
    }
  });
}

test("narrow guide drawings and the bill table fit with double size text", async ({ page }) => {
  for (const path of [OTHER_GUIDES.return, OTHER_GUIDES.bill]) {
    await page.goto(path);
    await setText(page, "200%");
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 340, 360, 390]) {
      await page.setViewportSize({ width, height: 800 });
      expect.soft(await tooWide(page), path + " at " + width).toEqual([]);
      const spills = await page
        .locator("figure, table")
        .evaluateAll((items) =>
          items
            .filter(
              (item) =>
                item.scrollWidth > item.clientWidth ||
                item.getBoundingClientRect().right >
                  item.parentElement!.getBoundingClientRect().right + 0.5,
            )
            .map((item) => item.tagName),
        );
      expect.soft(spills, path + " at " + width).toEqual([]);
      if (path !== OTHER_GUIDES.bill) continue;
      for (const label of ["New front brake discs", "Front brake discs worn"]) {
        const lines = await page
          .locator("figure")
          .getByText(label, { exact: true })
          .evaluate((span) => {
            const range = document.createRange();
            range.selectNodeContents(span);
            return range.getClientRects().length;
          });
        expect.soft(lines, label + " at " + width).toBeGreaterThan(0);
        expect.soft(lines, label + " at " + width).toBeLessThanOrEqual(label.split(" ").length);
      }
    }
  }
});
