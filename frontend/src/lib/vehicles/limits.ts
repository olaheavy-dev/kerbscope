/** The API's words over a limit (backend VisitorLimits.cs and ProviderException.cs), in the two parts that we show. */
export interface Limit {
  /** "busy" ends in a moment, and "daily" at midnight. */
  kind: "busy" | "daily";
  title: string;
  line?: string;
}

const KNOWN: readonly Required<Limit>[] = [
  {
    kind: "busy",
    title: "You have asked a lot in a short time.",
    line: "Wait a moment and try again.",
  },
  {
    kind: "daily",
    title: "You have reached today's limit for car checks.",
    line: "You can check more cars after midnight.",
  },
  {
    kind: "daily",
    title: "You have reached today's limit for ratings.",
    line: "You can rate more answers after midnight.",
  },
];

/** The limit that a message is about, or null. What our own page put after the API's words stays in `line`. */
export function limitOf(message: string): Limit | null {
  const known = KNOWN.find(({ title, line }) => message.startsWith(`${title} ${line}`));
  if (known) return { ...known, line: message.slice(known.title.length + 1) };
  // A newer API can have a limit that this page does not know.
  return message.startsWith("You have reached today's limit")
    ? { kind: "daily", title: message }
    : null;
}
