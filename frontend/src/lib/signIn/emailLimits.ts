// How many sign-in emails we ask Neon to send (#567, #585). The counts are in this server's memory: a restart starts
// them again, also the one of the month, and a second web server would have its own. Then the free plan of the email
// service is the last stop. An address is kept only as a code, for one day.
import { createHmac, randomBytes } from "node:crypto";

import type { SignInSettings } from "./settings";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** `address` is empty when no email went out, because Neon refused the address. */
type Sent = { at: number; address: string; visitor: string };

const key = randomBytes(32);
let sent: Sent[] = [];
/** Emails in one calendar month (UTC), such as "2026-12". Only a number, so no address stays longer than a day. */
let month = { name: "", emails: 0 };

export function forgetForTests() {
  sent = [];
  month = { name: "", emails: 0 };
}

/** One inbox can have many addresses: alex+1@ and alex+2@ are both alex@, and Gmail leaves out the dots. */
function inboxOf(address: string): string {
  const [name = "", domain = ""] = address.toLowerCase().split("@");
  const plain = name.split("+")[0] || name;
  const isGmail = domain === "gmail.com" || domain === "googlemail.com";
  return isGmail ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${domain}`;
}

type Counted = {
  /** For an address that Neon refuses. */
  noEmail: () => void;
  /** For an email that we never asked Neon for. */
  giveBack: () => void;
};

/** Counts an email, or says which limit is reached. */
export function countEmail(
  address: string,
  visitor = "shared",
  limits: Omit<SignInSettings["limits"], "callsHour" | "tokensHour">,
  now = Date.now(),
): { limit: "limit-hour" | "limit-day" | "limit-month" } | Counted {
  // Also when the server's clock was put back.
  sent = sent.filter(({ at }) => at <= now && now - at < DAY_MS);
  const name = new Date(now).toISOString().slice(0, 7);
  if (month.name !== name) month = { name, emails: 0 };
  if (month.emails >= limits.month) return { limit: "limit-month" };
  const theirs = sent.filter((one) => one.visitor === visitor);
  if (sent.filter((one) => one.address).length >= limits.day || theirs.length >= limits.visitorDay)
    return { limit: "limit-day" };
  const code = createHmac("sha256", key).update(inboxOf(address)).digest("hex");
  const isRecent = ({ at }: Sent) => now - at < HOUR_MS;
  if (
    sent.filter((one) => one.address === code && isRecent(one)).length >= limits.addressHour ||
    theirs.filter(isRecent).length >= limits.visitorHour
  )
    return { limit: "limit-hour" };
  const one = { at: now, address: code, visitor };
  sent.push(one);
  const counted = month;
  counted.emails += 1;
  return {
    noEmail: () => {
      // It still counts for the visitor, who could otherwise go on without end.
      one.address = "";
      counted.emails -= 1;
    },
    giveBack: () => {
      sent = sent.filter((other) => other !== one);
      counted.emails -= 1;
    },
  };
}
