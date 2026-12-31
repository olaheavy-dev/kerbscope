// Writes the lines about errors to our own log, a few each minute (#266). Nothing goes anywhere else.
import { safe } from "@/lib/console-lines";
import { writeQuietly } from "@/lib/write-quietly";

import { type Entry, lineOf } from "./entry";

export type { Entry };
export { lineOf };

const MINUTE_MS = 60_000;
/** For each source. Enough for one person who tries again. */
const MOST_PER_VISITOR = 5;
/**
 * For each source, so that a flood from browsers leaves room for what the server sees itself. Together at most
 * 60 entries a minute: about 26 MB a day, and Docker keeps 30 MB (docs/architecture/PRODUCTION.md).
 */
const MOST_PER_SOURCE = 30;

type Source = "browser" | "server";
type Minute = {
  start: number;
  written: Record<Source, number>;
  visitors: Map<string, number>;
  seen: Set<string>;
};

const newMinute = (start: number): Minute => ({
  start,
  written: { browser: 0, server: 0 },
  visitors: new Map(),
  seen: new Set(),
});

// Next.js builds each route and instrumentation.ts apart, each with its own copy of this file. They share one count.
const shared = globalThis as { kerbscopeErrors?: Minute };

export function forgetForTests() {
  delete shared.kerbscopeErrors;
}

/**
 * Whether this may be written now, and if so it is counted. Only a line that is written takes memory, so the counts
 * stay small however many reports arrive.
 */
function admit(same: string, source: Source, visitor: string): boolean {
  const now = Date.now();
  let minute = shared.kerbscopeErrors;
  // Also when the server's clock was put back.
  if (!minute || now < minute.start || now - minute.start >= MINUTE_MS)
    shared.kerbscopeErrors = minute = newMinute(now);

  // Apart for each source, so a browser's reports leave room for the faults that the server sees for that person.
  const counted = `${source} ${visitor}`;
  const byVisitor = minute.visitors.get(counted) ?? 0;
  if (
    minute.seen.has(same) ||
    minute.written[source] >= MOST_PER_SOURCE ||
    byVisitor >= MOST_PER_VISITOR
  )
    return false;
  minute.seen.add(same);
  minute.written[source] += 1;
  minute.visitors.set(counted, byVisitor + 1);
  return true;
}

/** Writes one line, or none when it is over a limit or has a value that is not ours. It never throws. */
export function record(entry: Entry, source: Source, visitor = "shared") {
  try {
    const line = lineOf(entry);
    if (!line) return;
    // The same error again, whoever has it. The time taken differs each time, so it does not count.
    const same = JSON.stringify([entry.kind, entry.place, entry.status, entry.reference]);
    if (!admit(same, source, visitor)) return;
    const { stdout } = process;
    writeQuietly(
      stdout,
      stdout.write.bind(stdout) as (...parts: unknown[]) => boolean,
      `${line}\n`,
    );
  } catch {
    // A fault here must not reach the person, or make another report.
  }
}

/**
 * Why the API gave no answer (#503), with the same limits as the lines above, and counted with the server's own.
 * The same reason again is what the guard on the console would print again (console-lines.ts). It never throws.
 */
export function recordReason(error: unknown, visitor = "shared") {
  try {
    if (admit(safe([error]), "server", visitor)) console.error(error);
  } catch {
    // As above.
  }
}
