// No line that the web server prints holds the address of a call, because an address can hold a number plate
// (#268, #388). Next.js prints addresses in several of its messages, so this looks at the text and not at which
// message it is.

// A "/" that does not follow a letter or a number, with the "http:" before it: "text/html" is not an address. A
// colour code ends in a letter, and an address can follow it.
const ADDRESS = /(?<=^|[^\w]|\u001b\[[\d;]*m)(?:[a-z][a-z\d+.-]*:)?\//i;

// A line of an error that says where in the code it happened. It holds a file's path, and no address.
const PLACE_IN_CODE = /^ {2,}at /;

/**
 * Takes out each address, and what follows it up to the next place in the code. An address that is printed
 * decoded can hold spaces and new lines, so nothing shows where it ends.
 */
export function withoutAddresses(text: string): string {
  const kept: string[] = [];
  let isAfterAddress = false;
  for (const line of text.split("\n")) {
    if (PLACE_IN_CODE.test(line)) {
      isAfterAddress = false;
      kept.push(line);
    } else if (!isAfterAddress) {
      const start = line.search(ADDRESS);
      isAfterAddress = start >= 0;
      kept.push(isAfterAddress ? `${line.slice(0, start)}{address}` : line);
    }
  }
  if (isAfterAddress && text.endsWith("\n")) kept.push("");
  return kept.join("\n");
}

/** Everything that is printed goes through these two streams, Next.js's own messages too. */
export function cleanConsole(streams: NodeJS.WriteStream[] = [process.stdout, process.stderr]) {
  for (const stream of streams) {
    const write = stream.write.bind(stream) as (...parts: unknown[]) => boolean;
    stream.write = (text: string | Uint8Array, ...rest: unknown[]) =>
      write(
        withoutAddresses(typeof text === "string" ? text : Buffer.from(text).toString()),
        ...rest,
      );
  }
}
