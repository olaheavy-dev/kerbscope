// Who is asking, for the API's limits for each visitor (#62). The API gets a code made from the address,
// never the address itself. The key is made when the server starts and is only in its memory, so a restart
// gives every address a new code. Neither the address nor the code is ever logged or saved.
import { createHmac, randomBytes } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";

/** The API reads this header. proxy.ts never passes on a browser's own, because it is not on its list. */
const HEADER = "x-kerbscope-visitor";

let key: Buffer | undefined;

/** The header for this request, with the visitor's code. */
export function visitorHeaders(request: Headers): Record<string, string> {
  const code = visitorCode(request);
  return code ? { [HEADER]: code } : {};
}

/**
 * The visitor's code, or none, and then the visitor shares one limit with all others without one.
 * The last address in X-Forwarded-For is the one that the proxy in front of us added. A visitor can write
 * anything before it. So that proxy must be the only way in to this server.
 */
export function visitorCode(request: Headers): string | undefined {
  const address = request.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const counted = address ? countedAs(address) : undefined;
  if (!counted) return;
  key ??= randomBytes(32);
  return createHmac("sha256", key).update(counted).digest("hex");
}

/** An IPv4 address as it is. An IPv6 address by its /64, because one home or phone has all of one. */
function countedAs(address: string): string | undefined {
  if (isIPv4(address)) return address;
  // A zone ("%eth0") says which network card, not who.
  const [plain = ""] = address.split("%");
  if (!isIPv6(plain)) return;
  const groups = groupsOf(plain);
  // IPv4 written as IPv6 (::ffff:203.0.113.7) is that IPv4 address. All of them share one /64.
  if (groups.slice(0, 6).join(":") === "0:0:0:0:0:ffff") {
    const [high = 0, low = 0] = groups.slice(6).map((group) => Number.parseInt(group, 16));
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** The eight groups, in one way of writing them. */
function groupsOf(address: string): string[] {
  // A URL writes an IPv6 address in one way: small letters, no leading zeros, and IPv4 as two groups.
  const written = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [start = "", end] = written.split("::");
  const before = start ? start.split(":") : [];
  if (end === undefined) return before;
  const after = end ? end.split(":") : [];
  return [...before, ...Array<string>(8 - before.length - after.length).fill("0"), ...after];
}
