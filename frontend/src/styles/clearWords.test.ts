import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The owner replaced these words on 29 December 2026 (#392). This reads every text that the code can show,
// in the pages and in the API, so an old phrase cannot come back.

const OLD_WORDS: readonly RegExp[] = [
  // The approved table.
  /when you go to see it/i,
  /when you talk about the price/i,
  /before you pay, ask the seller/i,
  /money owed on it/i,
  /the records behind this/i,
  /your ticks/i,
  /\bsums?\b/i,
  /failed at first/i,
  /internet address/i,
  /not settled yet/i,
  /\bmy rights\b/i,
  /enter reg\b|^reg\b/i,
  /worth a look, but/i,
  /nothing worrying/i,
  /^a seller or garage$/i,
  // The smaller fixes.
  /representative image/i,
  /change the shape/i,
  /advisories, minors, or failures/i,
  /you (?:probably )?pay to drive there/i,
  /odometer dropped/i,
  /changed dial/i,
  /petrol\/hybrid|UK ULEZ/i,
  /log book/i,
  /message the garage/i,
  /we did not link these to a line/i,
  /MOT fees at 25\.4/i,
  /free help from a person/i,
  /it starts again at midnight/i,
  /happy to help/i,
  /passed all 2/i,
  /the paper from the dealer/i,
  /we take out the number plate/i,
  /they are gone when/i,
  /you can skip this/i,
  /DVLA, DVSA or GOV\.UK/i,
  /\bthings? to ask about/i,
  /secret score|made-up repair price/i,
  /nearside prescribed|DPF & EXHAUST/i,
];

/** Texts with an old phrase that are not old words, each with the reason. */
const ALLOWED: readonly string[] = [
  // The name of a question in the code (garageMessage.ts). The person sees "The VAT and the total".
  "sums",
  // The owner's own words for About, "Who made Kerbscope" (infra#250, 28 December 2026), kept word for word.
  "A car's MOT history is free to look up, but it may be hard to read and visualise. Kerbscope puts it in plain English, whether you own the car or are thinking of buying it. It can also check the sums on a garage quote, and explain your rights if a car from a dealer has a fault.",
  // The words of the garage bill guide, which the owner approved as drafts (#296). The owner has still to say if "sums" may stay here.
  "Check the sums",
  "Check three things: the sums, the VAT, and why each job is needed. We cannot tell you if a price is too high, because we have no official source for garage prices. To compare prices, ask another garage for a written quote for the same work.",
  "How to check the sums, the VAT and the reason for each job before you say yes.",
];

/** Whole phrases only: "sums" is also a word in the code of the tests, and a person can type "my rights". */
const OLD_IN_ANSWERS = OLD_WORDS.filter(
  ({ source }) => / /.test(source) && !/my rights/.test(source),
);

const EXPRESSION = " … ";
const plain = (text: string) =>
  text
    .replace(/&apos;|&rsquo;|’/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Every string, template and text between tags. Not comments, and not the addresses of imports. */
function textsOf(file: string, code: string): string[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const texts: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (
      ts.isJsxText(node) ||
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node)
    ) {
      texts.push(plain(node.text));
    } else if (ts.isTemplateExpression(node)) {
      texts.push(
        plain(
          node.head.text +
            node.templateSpans.map((span) => EXPRESSION + span.literal.text).join(""),
        ),
      );
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return texts.filter(Boolean);
}

const pages = Object.entries(
  import.meta.glob<string>("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
).filter(([file]) => !/\.test\.tsx?$|\.d\.ts$|\/test\//.test(file));

const API = join(process.cwd(), "../backend/src");
const api = readdirSync(API, { recursive: true, encoding: "utf8" })
  .filter(
    (file) =>
      file.endsWith(".cs") && !/(?:^|\/)(?:bin|obj|\.nuget|\.local|Migrations)\//.test(file),
  )
  .map((file) => [file, readFileSync(join(API, file), "utf8")] as const);

/** The strings in C#. A comment line is not a string. */
const apiTexts = (code: string) =>
  [...code.replace(/^\s*\/\/.*$/gm, "").matchAll(/"(?:[^"\\\n]|\\.)*"/g)].map(([text]) =>
    plain(text),
  );

const texts = [
  ...pages.flatMap(([file, code]) => textsOf(file, code).map((text) => ({ file, text }))),
  ...api.flatMap(([file, code]) => apiTexts(code).map((text) => ({ file, text }))),
];

describe("the words that a person can see", () => {
  it("reads the pages and the API", () => {
    expect(texts.some(({ text }) => text === "Mileage over time")).toBe(true);
    expect(texts.some(({ file }) => file.endsWith("JevVerifiers.cs"))).toBe(true);
  });

  it.each(OLD_WORDS)("never says %s", (old) => {
    const found = texts.filter(({ text }) => old.test(text) && !ALLOWED.includes(text));
    expect(found.map(({ file, text }) => `${file}: ${text}`)).toEqual([]);
  });

  // A prepared answer with old words tests a page that nobody sees.
  it("has no old phrase in the answers that the tests prepare", () => {
    const FRONT = process.cwd();
    const files = ["src", "e2e", "journeys"].flatMap((folder) =>
      readdirSync(join(FRONT, folder), { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && /\.(?:test|spec)\.tsx?$/.test(file.name))
        .filter(({ name }) => name !== "clearWords.test.ts")
        .map(({ parentPath, name }) => join(parentPath, name)),
    );
    const found = files.flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/\bnot\.|queryBy|toHaveCount\(0\)|^\s*(?:it|test)\(|^\s*\/\//.test(line))
        .filter((line) => OLD_IN_ANSWERS.some((old) => old.test(line)))
        .map((line) => `${file}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });

  it("finds an old phrase in each kind of text, and not in a comment", () => {
    const code = `
      // The sums add up
      const a = "The sums add up"; const b = \`\${a} sums\`;
      const c = <p title="Our sums">Check the
        sums</p>;`;
    expect(textsOf("a.tsx", code).filter((text) => /\bsums\b/.test(text))).toHaveLength(4);
  });
});
