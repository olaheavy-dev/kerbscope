import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import GuidesPage, { metadata as listMetadata } from "@/app/guides/page";
import GuidePage, { metadata as guideMetadata } from "@/app/guides/what-each-mot-result-means/page";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { takeChatRequest } from "@/lib/chat/handoff";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push }),
}));

const GUIDE = "/guides/what-each-mot-result-means";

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

beforeEach(() => {
  push.mockReset();
  takeChatRequest();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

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

describe("the number plate box at the end of the guide", () => {
  const box = () => screen.getByRole("textbox", { name: "Number plate" });
  const press = () => fireEvent.click(screen.getByRole("button", { name: "Check this car" }));

  it("hands the plate to the chat, once, and in no address or storage", () => {
    render(<GuidePage />);
    fireEvent.change(box(), { target: { value: "yp17 kri" } });
    press();
    expect(push.mock.calls).toEqual([["/"]]);
    expect(box()).toHaveValue("");
    expect(window.location.href).not.toMatch(/yp17/i);
    expect(window.localStorage).toHaveLength(0);
    expect(window.sessionStorage).toHaveLength(0);
    expect(takeChatRequest()).toEqual({ topic: "Check", plate: "YP17KRI" });
    expect(takeChatRequest()).toBeNull();
  });

  it("has no name, so a browser that sends the form itself sends no plate", () => {
    render(<GuidePage />);
    expect(box()).not.toHaveAttribute("name");
  });

  it.each(["", "  ", "--"])("asks for a number plate when the box holds %j", (typed) => {
    render(<GuidePage />);
    fireEvent.change(box(), { target: { value: typed } });
    press();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a number plate");
    expect(box()).toHaveFocus();
    expect(box()).toHaveAccessibleDescription(/Enter a number plate/);
    expect(push).not.toHaveBeenCalled();
    act(() => void fireEvent.change(box(), { target: { value: "Y" } }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("offers no made-up car", () => {
    const { container } = render(<GuidePage />);
    expect(container.textContent).not.toMatch(/\b[A-Z]{2}\d{2} ?[A-Z]{3}\b|testing/);
  });
});

describe("the list of guides", () => {
  it("lists only the guide that exists, and says nothing of the others", () => {
    render(<GuidesPage />);
    const main = screen.getByRole("main");
    expect(within(main).getAllByRole("link")).toHaveLength(1);
    expect(within(main).getByRole("link", { name: "What each MOT result means" })).toHaveAttribute(
      "href",
      GUIDE,
    );
    expect(main).not.toHaveTextContent(/Before you buy|After you buy|MOT history|garage bill/);
    expect(main.querySelectorAll("[data-level]")).toHaveLength(4);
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
