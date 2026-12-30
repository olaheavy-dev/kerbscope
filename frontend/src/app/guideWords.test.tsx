import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import ReturnGuide, {
  metadata as returnMetadata,
} from "@/app/guides/can-i-return-a-faulty-car/page";
import HistoryGuide, {
  metadata as historyMetadata,
} from "@/app/guides/how-to-read-a-used-cars-mot-history/page";
import BillGuide, { metadata as billMetadata } from "@/app/guides/is-my-garage-bill-right/page";
import ViewingGuide, {
  metadata as viewingMetadata,
} from "@/app/guides/what-to-check-when-you-view-a-used-car/page";
import { GUIDES } from "@/lib/guides/guides";

vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push: vi.fn() }),
}));

// The owner chose the words of these guides. The files in WORDS hold them, and a page may not differ. A link in
// brackets, "([page][ref])", is in the Source line of its card.
const WORDS = "../docs/design-review/2026-review/guides/words";
const CITATION = /\s?\(\[([^\]]+)\]\[(\w+)\]\)/g;
const LINK = /\[([^\]]+)\](?:\[(\w+)\]|\((https:[^)]+)\))/g;

interface Group {
  heading: string;
  /** The words of each block, in order. */
  blocks: string[];
  links: Set<string>;
  /** Each section number that a link in brackets names, with its address. */
  numbers: string[];
}

function approved(issue: number) {
  const file = readFileSync(join(process.cwd(), WORDS, `${issue}.md`), "utf8");
  const [, words] = file.split("\n---\n");
  const address = new Map(
    [...file.matchAll(/^\[(\w+)\]: (\S+)$/gm)].map(([, ref, url]) => [ref!, url!]),
  );
  const groups: Group[] = [];
  let listText = "";
  let box: "none" | "title" | "body" = "none";
  for (const line of words!.split("\n").map((text) => text.trim())) {
    if (!line || /^\|[ |-]*\|$/.test(line)) continue;
    const listLine = /^\*\*One line for the list:\*\* (.+)$/.exec(line);
    if (listLine) {
      listText = listLine[1]!;
      continue;
    }
    // "Box at the end" is a name for the owner. The bold line under it is the heading.
    if (line === "### Box at the end") {
      box = "title";
      continue;
    }
    const named = /^(##|###) (.+)$/.exec(line);
    const bold = /^\*\*([^*]+)\*\*$/.exec(line)?.[1];
    // In the box, a second bold line is its button.
    if (named || (bold && box !== "body")) {
      const level = named ? (named[1] === "##" ? "H1" : "H2") : box === "title" ? "H2" : "H3";
      if (box === "title") box = "body";
      const heading = `${level}: ${named ? named[2] : bold}`;
      groups.push({ heading, blocks: [], links: new Set(), numbers: [] });
      continue;
    }
    const group = groups.at(-1)!;
    for (const [, name, ref] of line.matchAll(CITATION)) {
      const url = address.get(ref!)!;
      group.links.add(url);
      for (const number of name!.match(/\d[\d.]*|\(\d+\)/g) ?? []) {
        group.numbers.push(`${number} ${url}`);
      }
    }
    const text = line.replace(CITATION, "");
    for (const [, , ref, url] of text.matchAll(LINK)) group.links.add(url ?? address.get(ref!)!);
    const plain = text.replace(LINK, "$1").replace(/^(?:- |\d\. )/, "");
    // A row of a table is one block for each cell.
    const cells = plain.startsWith("|") ? plain.slice(1, -1).split("|") : [plain];
    for (const cell of cells) {
      const words = cell.replaceAll("*", "");
      if (words.trim()) group.blocks.push(words.trim());
    }
  }
  // "29 December 2026", or "29 and 30 December 2026" when a later change brought new sources.
  const days = /^Sources checked on ((?:\d+ and )?\d+) December 2026\.$/m.exec(words!)![1]!;
  return { groups, listText, days };
}

const wordsOf = (element: Element) => element.textContent!.replace(/\s+/g, " ").trim();
const BLOCKS = "h1, h2, h3, p, li, th, td, a[href^='/']:not(li a, p a)";

/** The page in the same form. Drawings and the numbers that lead to them are not part of the words. */
function shown(article: Element): Group[] {
  const copy = article.cloneNode(true) as Element;
  copy.querySelectorAll("figure, [aria-hidden=true]").forEach((part) => part.remove());
  const groups: Group[] = [];
  let read = "";
  for (const element of copy.querySelectorAll(BLOCKS)) {
    // The words of a list item with paragraphs are in the paragraphs.
    if (element.querySelector(BLOCKS)) continue;
    const words = wordsOf(element);
    if (/^H\d$/.test(element.tagName)) {
      groups.push({
        heading: `${element.tagName}: ${words}`,
        blocks: [],
        links: new Set(),
        numbers: [],
      });
      read += words;
      continue;
    }
    const group = groups.at(-1)!;
    for (const link of element.querySelectorAll("a[href^=https]")) {
      const url = link.getAttribute("href")!;
      group.links.add(url);
      for (const number of wordsOf(link).match(/\d[\d.]*|\(\d+\)/g) ?? []) {
        group.numbers.push(`${number} ${url}`);
      }
    }
    read += words;
    if (!words.startsWith("Source: ")) group.blocks.push(words);
  }
  // Nothing on the page stands outside those blocks.
  expect(read.replace(/\s/g, "")).toBe(copy.textContent!.replace(/\s/g, ""));
  return groups;
}

describe.each([
  [293, HistoryGuide, historyMetadata],
  [294, ViewingGuide, viewingMetadata],
  [295, ReturnGuide, returnMetadata],
  [296, BillGuide, billMetadata],
] as const)("the guide of #%i", (issue, Page, metadata) => {
  const { groups, listText, days } = approved(issue);
  const title = groups[0]!.heading.slice(4);

  it("says exactly the approved words, in their order", () => {
    render(<Page />);
    const ours = shown(screen.getByRole("article"));
    expect(groups.length).toBeGreaterThan(7);
    expect(ours.map(({ heading, blocks }) => [heading, ...blocks])).toEqual(
      groups.map(({ heading, blocks }) => [heading, ...blocks]),
    );
  });

  it("links each fact to its source in the same card, with the date", () => {
    render(<Page />);
    const article = screen.getByRole("article");
    const ours = shown(article);
    groups.forEach(({ heading, links, numbers }, index) => {
      expect([...ours[index]!.links].sort(), heading).toEqual([...links].sort());
      expect(ours[index]!.numbers, heading).toEqual(expect.arrayContaining(numbers));
    });
    const sources = within(article).getAllByText(/^Source:/);
    expect(sources.length).toBeGreaterThan(4);
    for (const source of sources) {
      const [, checked] = /, checked (.+) December 2026\.$/.exec(wordsOf(source))!;
      expect([days, ...days.split(" and ")]).toContain(checked);
    }
  });

  it("has a contents list whose links all lead to a part of the page", () => {
    const { container } = render(<Page />);
    const links = within(screen.getByRole("navigation", { name: "On this page" })).getAllByRole(
      "link",
    );
    expect(links.map((link) => `H2: ${wordsOf(link)}`)).toEqual(
      groups.map(({ heading }) => heading).filter((heading) => heading.startsWith("H2")),
    );
    for (const link of links) {
      const part = container.querySelector(link.getAttribute("href")!)!;
      expect(within(part as HTMLElement).getByRole("heading", { level: 2 })).toHaveTextContent(
        wordsOf(link),
      );
    }
  });

  it("has its title and its line on the list, and search engines may list it", () => {
    const guide = GUIDES.find((each) => each.title === title);
    expect(guide?.text).toBe(listText);
    expect(metadata.title).toBe(`${title} | Kerbscope`);
    expect(metadata.description).toBe(listText);
    expect(metadata.robots).toBeUndefined();
  });

  it("has one drawing, with words for a person who cannot see it, and no made-up car", () => {
    const { container } = render(<Page />);
    const drawing = screen.getByRole("figure");
    expect(drawing).toHaveAccessibleName(/.{20}/);
    for (const picture of drawing.querySelectorAll("svg")) {
      expect(picture).toHaveAttribute("aria-hidden", "true");
    }
    expect(container.textContent).not.toMatch(/\b[A-Z]{2}\d{2} ?[A-Z]{3}\b|for testing/i);
  });
});

it("labels the drawings that show data as an example", () => {
  for (const Page of [HistoryGuide, BillGuide]) {
    const { unmount } = render(<Page />);
    expect(screen.getByRole("figure")).toHaveTextContent("An example, not a real car");
    unmount();
  }
});

it.each([
  [HistoryGuide, "See the MOT history of a car", "Check a car", "/"],
  [ViewingGuide, "Get a checklist for this car", "Check a car", "/"],
  [ReturnGuide, "Check your rights", "Open the rights check", "/#rights"],
  [BillGuide, "Check your quote", "Open the quote check", "/#quote"],
])("ends with a button to the tool, and has no box of its own", (Page, box, name, address) => {
  render(<Page />);
  const end = within(screen.getByRole("region", { name: box }));
  expect(end.getByRole("link", { name })).toHaveAttribute("href", address);
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("the four stops under the car lead to their parts of the guide", () => {
  const { container } = render(<ViewingGuide />);
  const links = within(screen.getByRole("figure")).getAllByRole("link");
  expect(links.map(wordsOf)).toEqual([
    "Before you go",
    "At the car",
    "On the drive",
    "Before you pay",
  ]);
  for (const link of links) {
    const part = container.querySelector(link.getAttribute("href")!) as HTMLElement;
    expect(within(part).getByRole("heading", { level: 2 })).toHaveTextContent(wordsOf(link));
  }
});

it("a private sale never leads to the time limits in the drawing", () => {
  render(<ReturnGuide />);
  const paths = within(screen.getByRole("figure")).getAllByRole("listitem");
  const [dealer, privately] = ["A dealer", "A private seller"].map((name) =>
    paths.find((path) => path.textContent!.startsWith(name))!,
  );
  expect(dealer).toHaveTextContent(/30 days.*6 months/);
  expect(privately).toHaveTextContent("These time limits do not apply.");
  expect(privately).not.toHaveTextContent(/30 days|6 months|refund/i);
});

// Section 19(14) looks at when the fault appeared, not at how long the person has had the car. Someone whose fault began
// in month 5 and is still there in month 7 does not have to prove it.
it("asks for proof by when the fault appeared, not by how long the person has had the car", () => {
  render(<ReturnGuide />);
  const drawing = screen.getByRole("figure");
  const late = [
    drawing.getAttribute("aria-label")!,
    ...within(drawing).getAllByRole("listitem").map(wordsOf),
    ...screen.getAllByRole("heading").map(wordsOf),
  ].filter((words) => /after 6 months/i.test(words));
  expect(late.length).toBeGreaterThan(2);
  for (const words of late) {
    expect(words).toMatch(/fault (that appears |appears )?after 6 months/i);
    expect(words.replace(/fault (that appears |appears )?after 6 months/gi, "")).not.toMatch(
      /after 6 months/i,
    );
  }
  expect(drawing).not.toHaveAccessibleName(/since you got the car decides/);
  const card = screen.getByRole("heading", { name: /after 6 months/ }).parentElement!;
  expect(card).toHaveTextContent(
    "If the fault appeared in the first 6 months, you do not lose that help later.",
  );
});
