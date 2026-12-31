import { partsOf } from "@/lib/assistant/lead";
import { MARKDOWN_LINK, sourceName, WHERE_IN_UK } from "@/lib/assistant/notes";
import type { PassageWords } from "@/lib/vehicles/auditClient";
import { withPlainDates } from "@/lib/vehicles/dates";

/** A part of a saved answer: where it comes from, when we know, and its words. */
export interface SavedPart {
  source?: string;
  licence?: string;
  /** The words are the label of the earlier fact under it, or say that the new question has no answer. */
  isBold?: true;
  /** More than one when the passage has several parts, each with a small heading. */
  words: Pick<PassageWords, "title" | "words">[];
  /** Where in the UK it applies, with a Markdown link. */
  where?: string;
}

/** How the API begins a fact from a car's records, in AnswerFacts.cs: "DVSA mileage check: ..." or "DVLA: ...". */
const RECORD = /^((?:DVLA|DVSA)\b[^:\n]{0,60}:) (.+)$/;

/**
 * How the API writes a passage of our sources, in GuidePassage.cs: "MOT 5.2.3 (Tyre tread), Open Government Licence v3.0:
 * ...". Our own passages have no licence there, so only their names tell them from another sentence.
 */
const PASSAGE =
  /^(?:([^():\n]{1,40}) \((.{1,200}?)\), (Open Government Licence v3\.0)|(PLAYBOOK-\d+) \((.{1,200}?)\)): (.+)$/;

/** "Tyre tread: A tyre ...". The name of a part begins a sentence, and its words begin with a capital letter. */
const HEADING = /(?:^|(?<=[.!?)] ))([A-Z][^.:!?\n]{1,60}): (?=[A-Z])/g;

/** An Act or a regulation in full, or as our sources name it: "CRA 2015 s.22". */
const LAW = /\b(?:Act|Regulations) (?:19|20)\d\d\b|\b[A-Z]{2,} (?:19|20)\d\d (?:s|reg)\.\d/;

/**
 * What EarlierFact.cs puts around the fact of an earlier question. A line of its own, so that nobody reads that fact as the
 * answer to the new question.
 */
const OF_EARLIER_FACT = [
  "About your earlier question",
  "Kerbscope could not find a checked answer to your new question.",
];

/** A saved answer keeps no list of sources, so its words say if it is about the law. */
export const isAboutLaw = (answer: string) => LAW.test(answer);

/**
 * The parts of a saved answer. The chat draws the facts of a car as a card, and a passage from data of its own. A save
 * keeps neither, only one line for each. So here each line is a part, with where it comes from before it.
 */
export function savedParts(answer: string): SavedPart[] {
  const parts: SavedPart[] = [];
  let others: string[] = [];
  const endOthers = () => {
    if (others.length > 0) parts.push(...factsOf(others.join("\n")));
    others = [];
  };
  for (const line of answer.split("\n")) {
    const passage = OF_EARLIER_FACT.includes(line)
      ? { isBold: true as const, words: [{ title: null, words: line }] }
      : passageOf(line);
    if (!passage) others.push(line);
    else {
      endOthers();
      parts.push(passage);
    }
  }
  endOthers();
  return parts;
}

const factsOf = (text: string): SavedPart[] =>
  partsOf({ summary: text })
    .parts.flatMap((part) =>
      part.source || !/^DV[LS]A\b/m.test(part.text) ? [part] : linesOf(part.text),
    )
    .map(({ source, text }) => ({
      source: source && inWords(source),
      words: [{ title: null, words: withPlainDates(text) }],
    }));

function passageOf(line: string): SavedPart | null {
  const found = PASSAGE.exec(line);
  if (!found) return null;
  const [, ref = found[4], title = found[5], licence, , , all = ""] = found;
  const where = WHERE_IN_UK.find((each) => all.endsWith(` ${each.replace(MARKDOWN_LINK, "$1")}`));
  const text = where ? all.slice(0, -where.replace(MARKDOWN_LINK, "$1").length).trimEnd() : all;
  // As the chat writes it, in SourceLink.tsx.
  return { source: sourceName(title!, ref!), licence, words: headed(text), where };
}

/** The API puts the names of the parts before their words only when there are several. */
function headed(text: string): SavedPart["words"] {
  const names = [...text.matchAll(HEADING)];
  if (names.length < 2 || names[0]!.index > 0) return [{ title: null, words: text }];
  return names.map((name, at) => ({
    title: name[1]!,
    words: text.slice(name.index + name[0].length, names[at + 1]?.index).trimEnd(),
  }));
}

/** A source stands on a line of its own here, so it needs no colon, and "s.22" is written out. */
const inWords = (source: string) =>
  source
    .replace(/:$/, "")
    .replace(/ (s\.\d+(?:\(\d+\))*(?:(?:, | & )s\.\d+(?:\(\d+\))*)*)/, (_, short: string) => {
      const words = short.replaceAll("s.", "").replace(" & ", " and ");
      return `, ${/ /.test(words) ? "sections" : "section"} ${words}`;
    });

const linesOf = (text: string): { source?: string; text: string }[] =>
  text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [, source, words] = RECORD.exec(line) ?? [];
      return source ? { source, text: words! } : { text: line };
    });
