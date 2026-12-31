// A write to the log that nobody has to hear the end of (#266, #502).

type Stream = Pick<NodeJS.WriteStream, "once" | "off" | "listenerCount">;
type Write = (...parts: unknown[]) => boolean;

const ignore = () => {};

/**
 * When nobody reads the log any more, a write fails later, as an "error" event. Without a listener, Node.js makes that
 * an uncaught exception, which Next.js writes to the log again, without end. The same way as Node.js's own console:
 * https://github.com/nodejs/node/blob/main/lib/internal/console/constructor.js
 *
 * `parts` are what a stream's `write` takes: the text, then an encoding and a callback when the caller has them.
 */
export function writeQuietly(stream: Stream, write: Write, ...parts: unknown[]): boolean {
  const [text, ...rest] = parts;
  const encoding = rest.find((part) => typeof part === "string");
  const done = rest.find((part) => typeof part === "function") as
    ((error?: Error | null) => void) | undefined;
  stream.once("error", ignore);
  try {
    return write(text, encoding, (error?: Error | null) => {
      // This comes just before the event.
      if (error && stream.listenerCount("error") === 0) stream.once("error", ignore);
      done?.(error);
    });
  } finally {
    stream.off("error", ignore);
  }
}
