import { MARKDOWN_LINK, NOT_ADVICE, sourceName, WHERE_IN_UK } from "@/lib/assistant/notes";
import { csharp, passages } from "@/lib/assistant/testing/passages";

import { isAboutLaw, savedParts } from "./savedWords";

it("gives each fact from the records its own part, with plain dates", () => {
  expect(
    savedParts(
      "DVSA (sample data) mileage check: The mileage went down from 82,400 on 2025-06-12.\nDVLA: Taxed.\nWe compared 3 readings.",
    ),
  ).toEqual([
    {
      source: "DVSA (sample data) mileage check",
      words: [{ title: null, words: "The mileage went down from 82,400 on 12 June 2025." }],
    },
    { source: "DVLA", words: [{ title: null, words: "Taxed." }] },
    { words: [{ title: null, words: "We compared 3 readings." }] },
  ]);
});

it.each([
  ["s.22", "section 22"],
  ["s.19(14)", "section 19(14)"],
  ["s.19 & s.23", "sections 19 and 23"],
  ["s.9, s.20 & s.22", "sections 9, 20 and 22"],
  ["s.2 & s.3 (Trader scope)", "sections 2 and 3 (Trader scope)"],
])("writes %s as words, without the colon of the line", (short, words) => {
  expect(savedParts(`Consumer Rights Act 2015 ${short}: You have rights.`)[0]!.source).toBe(
    `Consumer Rights Act 2015, ${words}`,
  );
});

it("leaves every other answer whole, with its lines", () => {
  expect(savedParts("First line.\nSecond line: more.")).toEqual([
    { words: [{ title: null, words: "First line.\nSecond line: more." }] },
  ]);
  expect(savedParts("Consumer Rights Act 2015 s.22: You have 30 days.")).toEqual([
    {
      source: "Consumer Rights Act 2015, section 22",
      words: [{ title: null, words: "You have 30 days." }],
    },
  ]);
});

// Every passage of our sources, with each choice of its parts, as GuidePassage.cs writes it. A new passage or a new
// form there that this page cannot read fails here.
describe("a passage of our sources", () => {
  const plain = (text: string) => text.replace(MARKDOWN_LINK, "$1");
  const lineOf = (passage: (typeof passages)[number], words: string) => {
    const licence = passage.licence === "OGL-3.0" ? ", Open Government Licence v3.0" : "";
    return plain(
      `${passage.ref} (${passage.title})${licence}: ${words} ${passage.where ?? ""}`,
    ).trimEnd();
  };
  const onOneLine = (text: string) => text.replaceAll("\n", " ").replaceAll("  ", " ");
  /** All the parts of the passage, one by one and together. */
  const choices = ({ full, short, names }: (typeof passages)[number]) =>
    Array.from({ length: 2 ** short.length }, (_, choice) => {
      const parts = short
        .map((words, at) => ({ title: names[at]!, words }))
        .filter((_, at) => choice & (2 ** at));
      if (parts.length > 1) return parts;
      return [{ title: null, words: parts[0]?.words ?? full }];
    });

  it("is in the form that this page knows", () => {
    const code = csharp("Kerbscope.Agents/Harness/GuidePassage.cs");
    expect(code).toContain('part.Title is null ? part.Words : $"{part.Title}: {part.Words}"');
    expect(code).toContain('.ReplaceLineEndings(" ").Replace("  ", " ", StringComparison.Ordinal)');
    expect(code).toContain(
      '$"{Citation.SectionRef} ({Citation.Title}){(Citation.Licence == "OGL-3.0" ? ", Open Government Licence v3.0" : "")}: {OnOneLine} {Where}".TrimEnd()',
    );
    expect(code).toContain("withAddress: false");
  });

  it.each(passages)("has its source, its parts and its place: $ref", (passage) => {
    for (const parts of choices(passage)) {
      const text = parts.map(({ title, words }) => (title ? `${title}: ${words}` : words));
      const line = lineOf(passage, onOneLine(text.join(" ")));
      expect(savedParts(`Look at it first.\n${line}\n${line}`)).toEqual([
        { words: [{ title: null, words: "Look at it first." }] },
        ...Array(2).fill({
          source: sourceName(passage.title, passage.ref),
          licence: passage.licence === "OGL-3.0" ? "Open Government Licence v3.0" : undefined,
          words: parts.map(({ title, words }) => ({ title, words: plain(onOneLine(words)) })),
          where: passage.where,
        }),
      ]);
      if (passage.isLaw) expect(isAboutLaw(line)).toBe(true);
    }
  });

  it("knows each place that a source names, and has parts and places to test", () => {
    const places = new Set(passages.flatMap(({ where }) => where ?? []));
    expect([...places].toSorted()).toEqual(WHERE_IN_UK.toSorted());
    expect(passages.filter(({ short }) => short.length > 1).length).toBeGreaterThan(1);
  });

  it("is about the law when it names an Act, and not when it names the MOT manual", () => {
    expect(NOT_ADVICE).toBe("General information, not legal advice.");
    expect(isAboutLaw("The card provider can be liable (Consumer Credit Act 1974 s.75).")).toBe(
      true,
    );
    expect(isAboutLaw("the Consumer Rights Act 2015 remedies do not apply")).toBe(true);
    for (const passage of passages.filter(({ ref }) => /^(MOT|UK)/.test(ref)))
      expect(isAboutLaw(lineOf(passage, passage.full)), passage.ref).toBe(false);
    expect(isAboutLaw("DVLA: 2017 FORD, colour BLUE, tax status Taxed.")).toBe(false);
  });

  it("does not take another sentence for a passage", () => {
    for (const text of ["Note: ask the dealer (soon): it helps.", "Ask (now): Go. Then: Wait."])
      expect(savedParts(text)).toEqual([{ words: [{ title: null, words: text }] }]);
  });
});
