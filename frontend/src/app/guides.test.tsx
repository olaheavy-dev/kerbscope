import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import GuidesPage, { metadata as listMetadata } from "@/app/guides/page";
import GuidePage, { metadata as guideMetadata } from "@/app/guides/what-each-mot-result-means/page";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { FAULT_LEVELS, FaultLevelShape } from "@/components/guides/FaultLevelShape";
import { FactList } from "@/components/guides/GuideParts";
import { severityTone } from "@/lib/vehicles/severity";

const design = new DOMParser().parseFromString(
  readFileSync(
    join(process.cwd(), "../docs/design-review/2026-review/guides/direction-a.html"),
    "utf8",
  ),
  "text/html",
);
const DESIGN_ARTICLE = design.querySelector("#view-guide article")!;

/** A line break in a file is one space on the page. */
const wordsOf = (element: Element) => element.textContent!.replace(/\s+/g, " ").trim();
/** Each heading, paragraph, level, link and button with its own words, so that a lost space shows. */
const blocksOf = (element: Element) =>
  [
    ...element.querySelectorAll("h1, h2, h3, h4, p, li > strong, li > span, a, button, [popover]"),
  ].map((block) => `${block.tagName}: ${wordsOf(block)}`);
/** Every word in its order, so that no text outside those blocks is missed. Blocks have no space between them. */
const lettersOf = (element: Element) => element.textContent!.replace(/\s+/g, "");
const officialLinks = (element: Element) =>
  [...element.querySelectorAll("a[href^=https]")].map((link) => [
    link.getAttribute("href"),
    wordsOf(link),
  ]);

describe("the guide", () => {
  // The owner approved these words on 29 December 2026. A change needs a new answer.
  it("says exactly the approved words", () => {
    render(<GuidePage />);
    const contents = design.querySelector("#view-guide nav.contents")!;
    for (const [ours, approved] of [
      [screen.getByRole("article"), DESIGN_ARTICLE],
      [screen.getByRole("navigation", { name: "On this page" }), contents],
    ] as const) {
      expect(blocksOf(approved).length).toBeGreaterThan(5);
      expect(blocksOf(ours)).toEqual(blocksOf(approved));
      expect(lettersOf(ours)).toBe(lettersOf(approved));
    }
  });

  it("links each fact to its source, with the date", () => {
    render(<GuidePage />);
    const article = screen.getByRole("article");
    expect(officialLinks(article)).toEqual(officialLinks(DESIGN_ARTICLE));
    const sources = within(article).getAllByText(/^Source:/);
    expect(sources).toHaveLength(9);
    for (const source of sources) {
      expect(source).toHaveTextContent(/, checked 29 December 2026\.$/);
      expect(source.querySelectorAll("a").length).toBeGreaterThan(0);
    }
  });

  it("keeps both warnings about driving in view, and only the detail behind the button", () => {
    render(<GuidePage />);
    const short = screen.getByRole("region", { name: "Short answer" });
    const rows = within(short).getAllByRole("listitem");
    const inView = rows.map((row) => {
      const copy = row.cloneNode(true) as Element;
      copy.querySelector("[popover]")?.remove();
      return wordsOf(copy);
    });
    expect(inView).toEqual([
      "Dangerous: do not drive until it is repaired.",
      "Major: check if you can drive.",
    ]);
    expect(rows[0]!.querySelector("[data-level=dangerous]")).toBeInTheDocument();
    expect(rows[1]!.querySelector("[data-level=major]")).toBeInTheDocument();
    expect(within(short).getByRole("link", { name: "check if you can drive" })).toHaveAttribute(
      "href",
      "#drive",
    );
    expect(
      within(short).getByRole("button", { name: "About driving with a Major fault" }),
    ).toHaveAccessibleDescription(
      /^Only if the car is roadworthy\. With no valid MOT, also only to or from a repair/,
    );
  });

  it("shows a shape beside the word of each level, and hides it from a screen reader", () => {
    const { container } = render(<GuidePage />);
    const levels = within(screen.getByRole("region", { name: "The four levels" }));
    for (const name of ["Dangerous", "Major", "Minor", "Advisory"]) {
      const row = levels.getByRole("heading", { name, level: 4 }).parentElement!.parentElement!;
      expect(row.querySelector(`[data-level="${name.toLowerCase()}"]`)).toBeInTheDocument();
    }
    for (const shape of container.querySelectorAll("[data-level]")) {
      expect(shape).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("has a contents list whose links all lead to a part of the page", () => {
    const { container } = render(<GuidePage />);
    const links = within(screen.getByRole("navigation", { name: "On this page" })).getAllByRole(
      "link",
    );
    expect(links).toHaveLength(5);
    for (const link of links) {
      expect(container.querySelector(link.getAttribute("href")!)).toBeInTheDocument();
    }
  });

  it("has a title and a description, and search engines may list it", () => {
    expect(guideMetadata.title).toBe("What each MOT result means | Kerbscope");
    expect(guideMetadata.description).toBe(
      "Dangerous, Major, Minor and advisory: which ones fail, and when you can still drive.",
    );
    expect(guideMetadata.robots).toBeUndefined();
  });
});

// The owner, 29 December 2026: "Should the guide not just link to the home page instead of another text box".
it("ends the guide with a link to the home page, and no box for a number plate", () => {
  const { container } = render(<GuidePage />);
  const panel = screen.getByRole("region", { name: "See the MOT history of your car" });
  expect(panel).toHaveTextContent("You see the tester's own words for each fault.");
  expect(within(panel).getByRole("link", { name: "Check a car" })).toHaveAttribute("href", "/");
  expect(container.querySelector("input, form")).toBeNull();
  // No made-up car either.
  expect(container.textContent).not.toMatch(/\b[A-Z]{2}\d{2} ?[A-Z]{3}\b|testing/);
});

// The chat and the reports colour a fault by severityTone, so a level has one colour on the whole site.
it.each(FAULT_LEVELS)("colours %s as the rest of the site does", (level) => {
  const { container } = render(<FaultLevelShape level={level} />);
  const colours = [...container.querySelector("svg")!.classList].filter((name) =>
    name.startsWith("text-"),
  );
  const allowed = {
    danger: ["text-status-danger", "text-status-major"],
    warning: ["text-status-warning"],
    neutral: [],
  }[severityTone(level)];
  expect(colours).toHaveLength(1);
  expect(allowed).toContain(colours[0]);
});

it("gives every fact in one list the same line height, also when only one of them has a link", () => {
  const Icon = () => null;
  render(
    <FactList
      facts={[
        { Icon, text: "Words" },
        { Icon, text: <a href="https://www.gov.uk">A link</a> },
      ]}
    >
      Source
    </FactList>,
  );
  const [plain, linked] = screen.getAllByRole("listitem");
  expect(plain!.className).toBe(linked!.className);
});

describe("the list of guides", () => {
  it("lists the guides in the order that a person needs them", () => {
    render(<GuidesPage />);
    const groups = ["Before you buy", "After you buy"].map((name) => {
      const group = within(screen.getByRole("region", { name }));
      return group.getAllByRole("link").map((link) => link.textContent);
    });
    expect(groups).toEqual([
      [
        "What each MOT result means",
        "How to read a used car's MOT history",
        "What to check when you view a used car",
      ],
      ["Can I return a faulty car?", "Is my garage bill right?"],
    ]);
  });

  it("links to every guide page that exists, and to no other", () => {
    render(<GuidesPage />);
    const links = within(screen.getByRole("main")).getAllByRole("link");
    const pages = readdirSync(join(process.cwd(), "src/app/guides"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map(({ name }) => `/guides/${name}`);
    expect(links.map((link) => link.getAttribute("href")).sort()).toEqual(pages.sort());
  });

  it("has a title and a description, and search engines may list it", () => {
    expect(listMetadata.title).toBe("Guides for car buyers and owners | Kerbscope");
    expect(listMetadata.description).toBe(
      "Short answers in plain words. Each fact links to its official source.",
    );
    expect(listMetadata.robots).toBeUndefined();
  });
});

it("the header links to the guides, as in the design", () => {
  render(<SiteHeader page="other" />);
  expect(
    within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Guides" }),
  ).toHaveAttribute("href", "/guides");
});

// The header has no room for the link on a phone, so the footer is the way there.
it("is linked from the footer of every page", () => {
  render(<SiteFooter />);
  expect(screen.getByRole("link", { name: "Guides" })).toHaveAttribute("href", "/guides");
});
