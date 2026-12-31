// The one shape of a line about an error (#266). Each value comes from a list, or has a fixed form that cannot
// hold a number plate or words.
import { ALLOWED_PATHS } from "@/lib/api/allowed";
import { NOT_FOUND_PAGE, PAGES } from "@/lib/pages";
import { SIGN_IN_PATHS } from "@/lib/signIn/paths";

import { BROWSER_KINDS } from "./report";

const KINDS = [...BROWSER_KINDS, "server-error", "api-failed", "api-slow"] as const;
/** Our pages, our calls to the API and those for signing in. */
const PLACES = new Set<unknown>([...PAGES, NOT_FOUND_PAGE, ...ALLOWED_PATHS, ...SIGN_IN_PATHS]);
/** From the API, or Next.js's own number for an error on the server. */
const REFERENCE = /^(?:[0-9a-f]{32}|\d{1,20})$/;
const COMMIT = /^[0-9a-f]{7,40}$/;
const LONGEST_MS = 3_600_000;

export type Entry = {
  kind: (typeof KINDS)[number];
  place: string;
  status: number | null;
  /** How long the call took. */
  ms: number | null;
  reference: string | null;
};

const isWhole = (value: unknown, least: number, most: number) =>
  Number.isInteger(value) && Number(value) >= least && Number(value) <= most;
const hasForm = (value: unknown, form: RegExp) => typeof value === "string" && form.test(value);

/** The line, or nothing when a value is not one of ours. Any other field is left out. */
function write(entry: Entry, version: unknown): string | undefined {
  const { kind, place, status, ms, reference } = entry;
  const isOurs =
    KINDS.includes(kind) &&
    PLACES.has(place) &&
    (status === null || isWhole(status, 100, 599)) &&
    (ms === null || isWhole(ms, 0, LONGEST_MS)) &&
    (reference === null || hasForm(reference, REFERENCE));
  if (!isOurs) return;
  const safeVersion = hasForm(version, COMMIT) ? version : null;
  return JSON.stringify({
    event: "kerbscope-error",
    kind,
    place,
    status,
    ms,
    reference,
    version: safeVersion,
  });
}

/** With the commit that the image was made from (Dockerfile). */
export const lineOf = (entry: Entry) => write(entry, process.env.GIT_COMMIT);

/** For the guard on the console: true only for a whole line that `lineOf` could have made. */
export function isEntryLine(text: string): boolean {
  if (!text.startsWith('{"event":"kerbscope-error"')) return false;
  try {
    const read = JSON.parse(text);
    return write(read, read.version) === text;
  } catch {
    return false;
  }
}
