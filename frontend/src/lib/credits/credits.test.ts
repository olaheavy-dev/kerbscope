import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

import { expect, it } from "vitest";

import { CREDIT_GROUPS, LICENCES, OGL_STATEMENT, type Credit } from "@/lib/credits/credits";

/**
 * The window in the chat and our licence files must say the same. A picture, 3D car or font needs a line in the
 * LICENCE.md beside it (or in a folder above it), and each source that a LICENCE.md links to needs a credit.
 */
const SRC = join(import.meta.dirname, "../..");
const FILES = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
const MADE = FILES.filter((file) =>
  /\.(webp|png|jpe?g|gif|avif|svg|ico|glb|gltf|hdr|woff2?|ttf|otf|mp[34]|webm)$/.test(file),
);
/** Our own logo, drawn from our own font file. */
const LOGO = ["app/icon.svg", "app/apple-icon.png", "app/favicon.ico"];
const LICENCE_FILES = FILES.filter((file) => basename(file) === "LICENCE.md");

const CREDITS: Credit[] = CREDIT_GROUPS.flatMap(({ credits }) => credits);
const SOURCES = CREDITS.flatMap(({ sources }) => sources);
const creditOf = (id: string) => CREDITS.find((credit) => credit.id === id);

function licenceFor(file: string): string | null {
  for (let folder = dirname(file); folder.startsWith(SRC); folder = dirname(folder)) {
    const found = join(folder, "LICENCE.md");
    if (existsSync(found)) return found;
  }
  return null;
}

/** Without the part that says how to make a file again, which names tools and not sources. */
const wordsOf = (file: string) =>
  readFileSync(file, "utf8")
    .split(/^(?=#+ )/m)
    .filter((part) => !/^#+ .*\bagain\b/.test(part))
    .join("");

it("finds the files", () => {
  expect(MADE.length).toBeGreaterThan(30);
  expect(LICENCE_FILES.length).toBeGreaterThanOrEqual(4);
});

it.each(MADE.map((file) => relative(SRC, file)).filter((file) => !LOGO.includes(file)))(
  "%s is in a licence file",
  (file) => {
    const licence = licenceFor(join(SRC, file));
    expect(licence, "a LICENCE.md in its folder or above").not.toBeNull();
    // The whole name: "old-van.webp" is not a line for "van.webp".
    const names = readFileSync(licence!, "utf8").split(/[^\w.-]+/);
    expect(names).toContain(basename(file));
  },
);

it.each(LICENCE_FILES.map((file) => relative(SRC, file)))(
  "every source in %s has a credit",
  (file) => {
    const words = wordsOf(join(SRC, file));
    const known: string[] = [
      ...SOURCES.map(({ link }) => link),
      ...Object.values(LICENCES).map(({ link }) => link),
    ];
    const works = SOURCES.map(({ work }) => work);
    const links = [
      ...[...words.matchAll(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g)].map(([, text, link]) => ({
        text: text!,
        link: link!,
      })),
      ...[...words.matchAll(/^\[[^\]]+\]: *(https?:\S+)/gm)].map(([, link]) => ({
        text: "",
        link: link!,
      })),
    ];
    // The terms of a tool that we used are not a source.
    const missing = links.filter(
      ({ text, link }) =>
        !known.includes(link) && !works.includes(text) && !link.includes("/terms-of-use"),
    );
    expect(missing).toEqual([]);
  },
);

interface Made {
  title: string;
  author: string;
  license: string;
  source: string;
}

it.each(MADE.filter((file) => file.endsWith(".glb")).map((file) => basename(file, ".glb")))(
  "the 3D %s credits the makers that its own file names, and says what we changed",
  (id) => {
    const bytes = readFileSync(join(SRC, "assets/vehicles/3d", `${id}.glb`));
    const { asset } = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12))) as {
      asset: { extras: Made & { sources?: Made[] } };
    };
    const credit = creditOf(id);
    const shown = credit?.sources.map(({ work, maker, licence }) => ({
      work,
      maker,
      licence: LICENCES[licence].name.replace("CC0 1.0", "CC0"),
    }));
    expect(shown).toEqual(
      (asset.extras.sources ?? [asset.extras]).map(({ title, author, license }) => ({
        work: title,
        maker: author,
        licence: license,
      })),
    );
    expect(credit?.changes).toBeTruthy();
  },
);

it.each(MADE.filter((file) => file.endsWith(".woff2")).map((file) => basename(file, ".woff2")))(
  "the font %s has the copyright line of its licence",
  (id) => {
    const [line] = readFileSync(join(SRC, "fonts", `${id}-OFL.txt`), "utf8").split("\n");
    const [source] = creditOf(id)?.sources ?? [];
    // Only the words: the address in the published text of Onest does not answer any more.
    expect(line?.replace(/ \(https?:.*\)$/, "")).toBe(source?.copyright);
    expect(source?.licence).toBe("ofl");
  },
);

it("the site serves the whole text of each licence that asks for it", () => {
  const icons = readFileSync(join(SRC, "components/LICENCE.md"), "utf8");
  const texts = [
    readFileSync(join(SRC, "fonts/onest-OFL.txt"), "utf8"),
    readFileSync(join(SRC, "fonts/jetbrains-mono-OFL.txt"), "utf8"),
    /```text\n([\s\S]*?)```/.exec(icons)![1]!,
  ].map((text) => text.trim());
  const served = readFileSync(join(SRC, "../public/licences.txt"), "utf8");
  expect(served.split(/^=+ .+ =+$/m).map((text) => text.trim())).toEqual([
    "The licences of the fonts and icons on Kerbscope.",
    ...texts,
  ]);
  for (const id of ["ofl", "isc", "mit"] as const) expect(LICENCES[id].link).toBe("/licences.txt");
});

it("the icons have the copyright lines of their licences", () => {
  const words = readFileSync(join(SRC, "components/LICENCE.md"), "utf8");
  const icons = CREDIT_GROUPS.find(({ id }) => id === "icons")!.credits.flatMap((c) => c.sources);
  expect(icons.map(({ maker }) => maker)).toEqual(["Lucide", "Feather"]);
  for (const { copyright } of icons) expect(words).toContain(copyright);
});

/** Every picture of a car: the example on the home page is a changed copy of a model picture. */
const CAR_PICTURES = MADE.map((file) => relative(join(SRC, "assets"), file)).filter((file) =>
  /^(hero-car-cutout|example-car|vehicles\/(?!neutral\/|paint\/).+)\.webp$/.test(file),
);

it("every grey picture and paint area comes from a picture that has a credit", () => {
  const originals = CAR_PICTURES.map((file) =>
    file.startsWith("hero") ? "hatchback.webp" : basename(file),
  );
  const made = MADE.filter((file) => /vehicles\/(neutral|paint)\//.test(file));
  expect(made).toHaveLength(42);
  for (const file of made) expect(originals).toContain(basename(file));
});

it("every car picture credits the 3D car that it comes from, and says when AI made it", () => {
  const models = CAR_PICTURES.filter((file) => /models\/|example-car/.test(file));
  const shapes = CAR_PICTURES.filter((file) => !models.includes(file));
  expect(models).toHaveLength(16);
  expect(shapes).toHaveLength(6);

  const shown = creditOf("shape-pictures")!.sources;
  for (const file of shapes) {
    const id = file.startsWith("hero") ? "hatchback" : basename(file, ".webp");
    const { sources } = creditOf(id)!;
    expect(sources.length, id).toBeGreaterThan(0);
    expect(shown, id).toEqual(expect.arrayContaining([...sources]));
  }
  const model = creditOf("model-pictures")!;
  expect(model.sources).toEqual(creditOf("hatchback")!.sources);
  expect(model.changes).toMatch(/AI picture generator/);
});

it("every picture has a source, or a note that AI made it", () => {
  for (const { id, sources, changes } of CREDIT_GROUPS.find(({ id }) => id === "pictures")!.credits)
    expect(sources.length > 0 || /AI picture generator/.test(changes ?? ""), id).toBe(true);
});

/** The source files that a page shows, through every import of our own. */
function shownBy(page: string): Set<string> {
  const seen = new Set<string>();
  const read = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!/\.tsx?$/.test(file)) return;
    for (const [, from] of readFileSync(file, "utf8").matchAll(/from "(@\/[^"]+|\.\.?\/[^"]+)"/g)) {
      const path = from!.startsWith("@/") ? join(SRC, from!.slice(2)) : join(dirname(file), from!);
      const found = [path, `${path}.ts`, `${path}.tsx`].find((each) => FILES.includes(each));
      if (found) read(found);
    }
  };
  read(join(SRC, page));
  return seen;
}

it("names the pages that show the pictures made for a page", () => {
  const pictures = ["pricing-hero", "privacy-hero", "signin-hero"];
  // The pages in "with-account" are the same ones again, for when sign-in is on.
  const pages = FILES.filter((file) => basename(file) === "page.tsx")
    .map((file) => relative(join(SRC, "app"), file))
    .filter((page) => !page.startsWith("with-account/"));
  const uses = pictures.map((picture) =>
    pages.filter((page) => shownBy(join("app", page)).has(join(SRC, "assets", `${picture}.webp`))),
  );
  // Nobody sees the sign-in page until sign-in is switched on. Then the name needs that page too.
  expect(uses).toEqual([["page.tsx"], ["privacy/page.tsx"], ["sign-in/page.tsx"]]);
  expect(creditOf("page-pictures")!.name).toBe("Home and privacy pages");
});

it("says that an AI picture generator was used, and names no AI company", () => {
  const words = JSON.stringify(CREDIT_GROUPS);
  expect(readFileSync(join(SRC, "assets/LICENCE.md"), "utf8")).toMatch(/image generator/);
  expect(words).toMatch(/AI picture generator/);
  expect(words).not.toMatch(/openai|chatgpt|codex|anthropic|claude|gemini|midjourney/i);
});

it("credits DVLA and DVSA under the Open Government Licence, in the words that it asks for", () => {
  const records = CREDIT_GROUPS.find(({ id }) => id === "records")!;
  const sources = records.credits.flatMap((credit) => credit.sources);
  expect(new Set(sources.map(({ maker }) => maker))).toEqual(new Set(["DVLA", "DVSA"]));
  expect(sources.every(({ licence }) => licence === "ogl")).toBe(true);
  expect(records.note).toBe(OGL_STATEMENT);
  expect(records.licence).toBe("ogl");
  expect(OGL_STATEMENT).toBe(
    "Contains public sector information licensed under the Open Government Licence v3.0.",
  );
});

it("has one id for each credit, and no dash between words", () => {
  expect(new Set(CREDITS.map(({ id }) => id)).size).toBe(CREDITS.length);
  expect(JSON.stringify(CREDIT_GROUPS)).not.toMatch(/[–—]| - /);
});
