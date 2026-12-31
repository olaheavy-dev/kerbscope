import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { GuidePassage } from "@/lib/vehicles/auditClient";

// The source passages of the API, written as AnswerFacts.cs writes them. Nothing here is made up.
const BACKEND = join(process.cwd(), "../backend");
const SEED = join(BACKEND, "data/rag-seed");
export const csharp = (file: string) => readFileSync(join(BACKEND, "src", file), "utf8");
export const passages = readdirSync(SEED, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md"))
  .flatMap((file) => {
    const text = readFileSync(join(SEED, file), "utf8");
    const licence = /^licence: (.+)$/m.exec(text)![1]!;
    const where = /^where: (.+)$/m.exec(text)?.[1];
    const isLaw = /^canonical_url: https:\/\/www\.legislation\.gov\.uk\//m.test(text);
    return text
      .split(/^## /m)
      .slice(1)
      .map((section) => {
        const [, ref, title, body] = /^\[([^\]]+)\]\s+(.+)\n([^]+)$/.exec(section)!;
        const [full, ...parts] = body!.split(/^### In short: .+$/m);
        const names = [...body!.matchAll(/^### In short: (.+)$/gm)].map((name) => name[1]!);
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
          title: title!,
          full: full!.trim(),
          short,
          names,
          where,
          isLaw,
          licence,
          guide: {
            ...guide,
            words: [{ title: null, words: content, links: [], freeAdvice: null }],
          } satisfies GuidePassage,
          // As GuidePassage.cs writes it.
          line: `${ref} (${title})${licence === "OGL-3.0" ? ", Open Government Licence v3.0" : ""}: ${content}`,
        };
      });
  });
