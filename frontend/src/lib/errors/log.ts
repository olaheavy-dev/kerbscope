// Writes the lines about errors to our own log, a few each minute (#266). Nothing goes anywhere else.
import { type Entry, lineOf } from "./entry";

export type { Entry };
export { lineOf };

const MINUTE_MS = 60_000;
/** For each source. Enough for one person who tries again. */
const MOST_PER_VISITOR = 5;
/**
 * For each source, so that a flood from browsers leaves room for what the server sees itself. Together at most
 * 60 lines a minute: about 26 MB a day, and Docker keeps 30 MB (docs/architecture/PRODUCTION.md).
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

const ignore = () => {};

/**
 * When nobody reads the log any more, a write fails later, as an "error" event. Without a listener, Node.js makes that
 * an uncaught exception, which Next.js writes to the log again, without end. The same way as Node.js's own console:
 * https://github.com/nodejs/node/blob/main/lib/internal/console/constructor.js
 */
function writeQuietly(text: string) {
  const { stdout } = process;
  stdout.once("error", ignore);
  try {
    stdout.write(text, (error) => {
      // This comes just before the event.
      if (error && stdout.listenerCount("error") === 0) stdout.once("error", ignore);
    });
  } finally {
    stdout.off("error", ignore);
  }
}

/**
 * Writes one line, or none when it is over a limit or has a value that is not ours. It never throws.
 * Only a line that is written takes memory, so the counts stay small however many reports arrive.
 */
export function record(entry: Entry, source: Source, visitor = "shared") {
  try {
    const line = lineOf(entry);
    if (!line) return;
    const now = Date.now();
    let minute = shared.kerbscopeErrors;
    // Also when the server's clock was put back.
    if (!minute || now < minute.start || now - minute.start >= MINUTE_MS)
      shared.kerbscopeErrors = minute = newMinute(now);

    // The same error again, whoever has it. The time taken differs each time, so it does not count.
    const same = JSON.stringify([entry.kind, entry.place, entry.status, entry.reference]);
    // Apart for each source, so a browser's reports leave room for the faults that the server sees for that person.
    const counted = `${source} ${visitor}`;
    const byVisitor = minute.visitors.get(counted) ?? 0;
    if (
      minute.seen.has(same) ||
      minute.written[source] >= MOST_PER_SOURCE ||
      byVisitor >= MOST_PER_VISITOR
    )
      return;
    minute.seen.add(same);
    minute.written[source] += 1;
    minute.visitors.set(counted, byVisitor + 1);
    writeQuietly(`${line}\n`);
  } catch {
    // A fault here must not reach the person, or make another report.
  }
}
