// @vitest-environment node
import { cleanConsole, withoutAddresses } from "./console-lines";

describe("a text for the console", () => {
  it.each([
    ["Body too large for /MK15CLI. See the docs.\n", "Body too large for {address}\n"],
    ["Cannot read '/about?reg=MK15CLI', sorry", "Cannot read '{address}"],
    ["fetch http://127.0.0.1:1/MK15CLI failed", "fetch {address}"],
    ["GET mk15cli://car", "GET {address}"],
    ["\u001b[31m/MK15CLI\u001b[39m", "\u001b[31m{address}"],
    // Decoded, an address can hold a space or a new line.
    ["No image at /a\nMK15 CLI 404\n", "No image at {address}\n"],
  ])("loses an address and what follows it: %j", (text, expected) => {
    expect(withoutAddresses(text)).toBe(expected);
  });

  it.each(["✓ Ready in 81ms\n", "text/html and 1/2, at 12:30\n", "\n", ""])(
    "stays as it is with no address: %j",
    (text) => {
      expect(withoutAddresses(text)).toBe(text);
    },
  );

  it("keeps an error's words, its place and its code", () => {
    const text = [
      "Error: The quote has no lines",
      "    at check (/app/.next/server/chunks/quote.js:12:7)",
      "    at async file:///app/server.js:3:1 {",
      "  code: 'ECONNRESET',",
      "  digest: '123'",
      "}",
      "",
    ].join("\n");
    expect(withoutAddresses(text)).toBe(text);
    expect(withoutAddresses(text.replace("no lines", "no lines at /MK15CLI\nMK15CLI"))).toBe(
      text.replace("no lines", "no lines at {address}"),
    );
  });
});

describe("the console", () => {
  it("cleans text and bytes, and passes the rest on", () => {
    const write = vi.fn(() => true);
    const stream = { write } as unknown as NodeJS.WriteStream;
    cleanConsole([stream]);
    const done = () => {};

    expect(stream.write("at /MK15CLI", "utf8", done)).toBe(true);
    stream.write(Buffer.from("at /MK15CLI"));

    expect(write).toHaveBeenNthCalledWith(1, "at {address}", "utf8", done);
    expect(write).toHaveBeenNthCalledWith(2, "at {address}");
  });
});
