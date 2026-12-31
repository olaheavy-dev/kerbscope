// How many sign-in emails we ask Neon to send (#567). The counts are in this server's memory: a restart starts them
// again, and a second web server would have its own. An address is kept only as a code, for one day.
import { createHmac, randomBytes } from "node:crypto";

import type { SignInSettings } from "./settings";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

type Sent = { at: number; address: string; visitor: string };

const key = randomBytes(32);
/** At most as many as the limit for the day, because an email that is refused is not in it. */
let sent: Sent[] = [];

export function forgetForTests() {
  sent = [];
}

/** One inbox can have many addresses: alex+1@ and alex+2@ are both alex@, and Gmail leaves out the dots. */
function inboxOf(address: string): string {
  const [name = "", domain = ""] = address.toLowerCase().split("@");
  const plain = name.split("+")[0] || name;
  const isGmail = domain === "gmail.com" || domain === "googlemail.com";
  return isGmail ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${domain}`;
}

/** Counts an email and gives a way to take it back, or says which limit is reached. */
export function countEmail(
  address: string,
  visitor = "shared",
  limits: SignInSettings["limits"],
  now = Date.now(),
): { limit: "limit-hour" | "limit-day" } | { takeBack: () => void } {
  // Also when the server's clock was put back.
  sent = sent.filter(({ at }) => at <= now && now - at < DAY_MS);
  if (sent.length >= limits.day) return { limit: "limit-day" };
  const code = createHmac("sha256", key).update(inboxOf(address)).digest("hex");
  const lately = sent.filter(({ at }) => now - at < HOUR_MS);
  if (
    lately.filter((one) => one.address === code).length >= limits.addressHour ||
    lately.filter((one) => one.visitor === visitor).length >= limits.visitorHour
  )
    return { limit: "limit-hour" };
  const one = { at: now, address: code, visitor };
  sent.push(one);
  return { takeBack: () => void (sent = sent.filter((other) => other !== one)) };
}
