import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { GuidePassage } from "@/lib/vehicles/auditClient";

import { partsOf, splitLead } from "./lead";

// Many answers made from parts that are easy to cut in the wrong place. We know where each sentence ends, because
// each is one part.
const CLEAN = [
  "You can ask the dealer for a free repair within six months of the day that you got the car.",
  "A dealer must sell a car that is of satisfactory quality, as the Consumer Rights Act 2015 says.",
  "The MOT on 3 March 2025 found a leaking brake hose, which a garage has to repair before the next test.",
  "Is the car still inside the first 30 days, and do you want to return it to the dealer for a refund?",
];
const TRICKY = [
  "Under s.75 a card company can share the responsibility for a price from £100.01 to £30,000.",
  "The repair cost £1.50 more than the total of 12.5 hours on the quote that the garage wrote.",
  "Some faults, e.g. Rust near a mounting, can come back after a repair that is not done well.",
  "See No. 5 on the list, or ask Mr. Smith at the garage what the words on the old quote mean.",
  "The dealer said “It is fine. Drive it.” and then sold the car on the same day to somebody.",
  "The dealer said 'It is fine. Drive it.' and then sold the car on the same day to somebody.",
  "The dealer said ‘It is fine. Drive it.’ and then sold the car on the same day to somebody.",
  "Ask Prof. Jones or Messrs. Hill about it, because they wrote the report on the car last year.",
  "The parts are in fig. Two of the report, exc. The brake pads that the garage put in last year.",
  "The limit (see gov.uk. It can change.) is the one that was there on the day that you asked.",
  "The work took approx. Two days, etc. Nobody wrote down which parts the garage had replaced.",
  "1. Brakes",
  "- a new tyre",
  "What to ask the dealer:",
];
const NEXT = [
  "Keep the messages.",
  "Ask for it in writing.",
  "- first the brakes\n- then the tyres",
];
const words = (text: string) => text.split(/\s+/).filter(Boolean);

function* made() {
  const all = [...CLEAN, ...TRICKY];
  for (const first of all)
    for (const second of [...all, ...NEXT])
      for (const third of ["", ...NEXT, CLEAN[1]!])
        for (const gap of [" ", "\n", "\n\n"])
          yield { first, text: [first, second, third].filter(Boolean).join(gap), gap };
}

describe("the first sentence of an answer", () => {
  it("is cut only where a sentence ends, and no word is lost or moved", () => {
    let cut = 0;
    let count = 0;
    for (const { first, text } of made()) {
      count++;
      const { lead, rest } = splitLead(text);
      expect(words(`${lead} ${rest}`)).toEqual(words(text));
      if (!lead || !rest) continue;
      cut++;
      expect(lead).toBe(first);
    }
    expect(count).toBeGreaterThan(1_500);
    expect(cut).toBeGreaterThan(300);
  });

  it("is found in every plain answer", () => {
    for (const first of CLEAN)
      for (const gap of [" ", "\n"])
        expect(splitLead(`${first}${gap}${CLEAN[1]}`)).toEqual({ lead: first, rest: CLEAN[1] });
  });

  it("is found after a number with a dot in it", () => {
    for (const first of TRICKY.slice(0, 2))
      expect(splitLead(`${first} ${CLEAN[0]}`).lead).toBe(first);
  });

  it.each(TRICKY.slice(2))("is not guessed: %s", (first) => {
    const text = `${first} ${CLEAN[0]} ${CLEAN[1]}`;
    expect(splitLead(text)).toEqual({ lead: "", rest: text });
  });

  it("is the whole of a short answer", () => {
    expect(splitLead("It passed.")).toEqual({ lead: "It passed.", rest: "" });
    expect(splitLead("It passed. It is due in May.").rest).toBe("");
  });

  it("is not large when it is very long, or the answer has only one long sentence", () => {
    const long = `The dealer ${"and the garage ".repeat(20)}agreed.`;
    expect(splitLead(long).lead).toBe("");
    expect(splitLead(`${long} ${CLEAN[0]}`).lead).toBe("");
  });
});

// The source passages of the API, written as AnswerFacts.cs writes them. Nothing here is made up.
const BACKEND = join(process.cwd(), "../backend");
const SEED = join(BACKEND, "data/rag-seed");
const csharp = (file: string) => readFileSync(join(BACKEND, "src", file), "utf8");
const passages = readdirSync(SEED, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md"))
  .flatMap((file) => {
    const text = readFileSync(join(SEED, file), "utf8");
    const licence = /^licence: (.+)$/m.exec(text)![1]!;
    return text
      .split(/^## /m)
      .slice(1)
      .map((section) => {
        const [, ref, title, body] = /^\[([^\]]+)\]\s+(.+)\n([^]+)$/.exec(section)!;
        const [full, ...parts] = body!.split(/^### In short: .+$/m);
        // As MarkdownRagChunker.cs reads them: without the labelled lines, and lines together are one paragraph.
        const short = parts.map((part) =>
          part
            .replace(/^(Use for|Until [\d-]+|Link|Free advice): .+$/gm, "")
            .trim()
            .replace(/(?<=\S)\n(?=\S)/g, " ")
            .replace(/\n+/g, "\n"),
        );
        // What the page shows first: the short words, when somebody has approved them.
        const content = short[0] ?? full!.trim();
        const guide = {
          factId: "source.1",
          fullText: null,
          where: null,
          citation: {
            sectionRef: ref!,
            title: title!,
            canonicalUrl: "https://example.test",
            licence: licence!,
          },
        };
        return {
          ref: ref!,
          content,
          short,
          guide: {
            ...guide,
            words: [{ title: null, words: content, links: [], freeAdvice: null }],
          } satisfies GuidePassage,
          // As GuidePassage.cs writes it.
          line: `${ref} (${title})${licence === "OGL-3.0" ? ", Open Government Licence v3.0" : ""}: ${content}`,
        };
      });
  });

/** The first sentence of these is too long to be large, so all of the text has the usual size. */
const TOO_LONG = ["CRA 2015 s.23", "CCR 2013 reg.29", "CCA 1974 s.99", "CCA 1974 s.100"];

describe("an answer from our sources", () => {
  it("has a large sentence, except where the first one is too long", () => {
    const without = passages.filter(({ content }) => splitLead(content, true).lead === "");
    expect(without.map(({ ref }) => ref).toSorted()).toEqual(TOO_LONG.toSorted());
    expect(passages).toHaveLength(20);
  });

  it("is in the forms that this page knows", () => {
    const facts = csharp("Kerbscope.Agents/Harness/AnswerFacts.cs");
    expect(csharp("Kerbscope.Agents/Harness/GuidePassage.cs")).toContain(
      '$"{Citation.SectionRef} ({Citation.Title}){(Citation.Licence == "OGL-3.0" ? ", Open Government Licence v3.0" : "")}: {OnOneLine} {Where}"',
    );
    expect(facts).toContain('$"{report.StatutoryCitation}: {report.Summary}"');
  });

  it.each(passages)("has its source apart, and its first sentence large: $ref", (passage) => {
    const { ref, content, line, guide } = passage;
    expect(partsOf({ summary: line, guides: [guide] })).toEqual({ parts: [], guides: [guide] });
    const { lead, rest } = splitLead(content, true);
    if (TOO_LONG.includes(ref)) {
      expect({ lead, rest }).toEqual({ lead: "", rest: content });
      return;
    }
    expect(lead).not.toBe("");
    expect(words(`${lead} ${rest}`)).toEqual(words(content));
    // One sentence: no full stop with a capital letter after it in `lead`, and a new sentence after it.
    expect(lead).toMatch(/^[A-Z].*\.$/);
    expect(lead).not.toMatch(/\.\)?\s+[A-Z]/);
    expect(rest).toMatch(/^[A-Z]/);
  });

  it("has short words with a large first sentence", () => {
    // One part has no words yet, because nobody has approved any.
    const short = passages.flatMap((passage) => passage.short).filter(Boolean);
    expect(short).toHaveLength(18);
    for (const text of short) {
      const { lead, rest } = splitLead(text, true);
      expect(lead).toMatch(/^[A-Z].*\.$/);
      expect(words(`${lead} ${rest}`)).toEqual(words(text));
    }
  });

  it("has a source for each time limit of the rights check", () => {
    const code = csharp("Kerbscope.Core/Verifiers/JevVerifiers.cs");
    const reports = code.split("new CraEligibilityReport(").slice(1);
    expect(reports).toHaveLength(4);
    for (const report of reports) {
      const citation = /"(Consumer Rights Act 2015 s\.[^"]+)"/.exec(report)![1]!;
      const text =
        "Day 20 of 30: Short-term right to reject for a full refund is active (10 days remaining until 2090-07-10).";
      const rest =
        "Under CRA 2015 s.22, the 30-day period pauses while the dealer carries out a repair or replacement.";
      expect(partsOf({ summary: `${citation}: ${text} ${rest}` }).parts).toEqual([
        { source: `${citation}:`, text: `${text} ${rest}` },
      ]);
      expect(splitLead(`${text} ${rest}`, true)).toEqual({ lead: text, rest });
    }
  });

  it("puts the checked facts before the passages, and loses no words", () => {
    const [one, two] = passages as [(typeof passages)[0], (typeof passages)[0]];
    const guides = [one.guide, two.guide];
    expect(partsOf({ summary: `Keep it.\nAsk now.\n${one.line}\n${two.line}`, guides })).toEqual({
      parts: [{ text: "Keep it.\nAsk now." }],
      guides,
    });
    // The page and the API can be of two versions for a moment.
    expect(partsOf({ summary: "Other words.", guides })).toEqual({
      parts: [{ text: "Other words." }],
      guides: [],
    });
    for (const text of ["Note: ask the dealer (soon): it helps.", "One.\n\nTwo.", one.line])
      expect(partsOf({ summary: text })).toEqual({ parts: [{ text }], guides: [] });
  });
});
