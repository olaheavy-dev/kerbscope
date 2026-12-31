// After start-up, the web server prints only what is known to be safe, because a message can hold the address of a
// call, and that can hold a number plate (#268, #388). `next dev` prints every message in full.
import { existsSync } from "node:fs";
import { sep } from "node:path";

import { isEntryLine } from "@/lib/errors/entry";
import { writeQuietly } from "@/lib/write-quietly";

export const HIDDEN =
  "A message is hidden here, because it can hold an address. Use `next dev` to see it.";

const START_UP =
  /^(?:|▲ Next\.js [\d.]{1,20}|✓ (?:Ready in|Running next\.config took) [\d.]{1,9}m?s|- (?:Local|Network): +http:\/\/[\d.:]{1,30})\n?$/;
const NAME = /^[A-Za-z]{1,40}$/;
const CODE = /^(?:(?:UND_)?ERR_[A-Z_]{1,60}|E[A-Z]{2,20})$/;
const DIGEST = /^\d{1,20}$/;
const PLACE = /^ {4}at (?:.{1,200} \()?(?:file:\/\/)?(\/[^\s():]{1,300}):(\d{1,7}):(\d{1,7})\)?$/;

/** The kind of an error, and where in our own files it happened. Never its message. */
function describe(error: Error): string {
  const { code, digest, cause } = error as {
    code?: unknown;
    digest?: unknown;
    cause?: { code?: unknown; cause?: { code?: unknown } | null } | null;
  };
  const allowed = [
    // The browser's kind of error has its reason in its name, such as TimeoutError.
    [error instanceof DOMException ? error.name : error.constructor.name, NAME],
    [code, CODE],
    [digest, DIGEST],
    // Why a call failed, for example ECONNREFUSED.
    [cause?.code, CODE],
    // Next.js wraps the error of an answer that was cut.
    [cause?.cause?.code, CODE],
  ] as const;
  const kind = allowed.flatMap(([word, form]) =>
    typeof word === "string" && form.test(word) ? [word] : [],
  );
  // The places come last, after the message.
  const lines = String(error.stack).slice(-8_000).split("\n");
  const places = lines.flatMap((line) => {
    const [, file = "", row, column] = PLACE.exec(line) ?? [];
    // A message can hold a line that looks like a place, so the file has to be there. The comment stops the build
    // copying the whole project into the server, as in secrets.ts.
    const isOurs =
      file.startsWith(process.cwd() + sep) && existsSync(/*turbopackIgnore: true*/ file);
    return isOurs ? [`    at ${file}:${row}:${column}`] : [];
  });
  return [kind.join(" "), ...places].join("\n");
}

let isBusy = false;

/** What may be printed of these parts. It never throws, and an error that prints while it is read gets HIDDEN. */
export function safe(parts: unknown[]): string {
  if (isBusy) return HIDDEN;
  isBusy = true;
  try {
    const error = parts.find((part) => part instanceof Error);
    if (error) return describe(error);
    const [text = ""] = parts;
    if (parts.length > 1 || typeof text !== "string") return HIDDEN;
    const line = text.trimEnd();
    // Also our own line about an error (#266), when each of its values is one of ours.
    return START_UP.test(text) || isEntryLine(line) ? line : HIDDEN;
  } catch {
    return HIDDEN;
  } finally {
    isBusy = false;
  }
}

export function guardConsole(server = process, target = console) {
  for (const [stream, methods] of [
    [server.stdout, ["log", "info", "debug", "dir", "table"]],
    [server.stderr, ["error", "warn", "trace"]],
  ] as const) {
    const write = stream.write.bind(stream) as (...parts: unknown[]) => boolean;
    const print = (...parts: unknown[]) => writeQuietly(stream, write, ...parts);
    for (const method of methods) {
      target[method] = (...parts: unknown[]) => void print(`${safe(parts)}\n`);
    }
    stream.write = (text: unknown, ...rest: unknown[]) => print(`${safe([text])}\n`, ...rest);
  }
  // Node.js prints its own warnings past the console, and one about a bad address holds it.
  server.removeAllListeners("warning").on("warning", (warning) => target.warn(warning));
}
