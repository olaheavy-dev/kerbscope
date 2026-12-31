// The tokens that prove a person to our API, kept until shortly before they end, so that not every call waits for
// Neon. Each is kept under the session that got it, and under nothing else: not a person, an address or an email.
import { createHash } from "node:crypto";

/** A token is not used in its last minute, because the call must also arrive. */
const SPARE_MS = 60_000;
/** About 1 kB each. Over this, the oldest goes, and that person's next call asks Neon again. */
const MOST = 1_000;

type Kept = { token: string; until: number };
type Store = { kept: Map<string, Kept>; asked: Map<string, Promise<string | undefined>> };

// Next.js builds each route apart, each with its own copy of this file. Signing out has to reach the same tokens.
const shared = globalThis as { kerbscopeTokens?: Store };
const store = () => (shared.kerbscopeTokens ??= { kept: new Map(), asked: new Map() });

const codeOf = (session: string) => createHash("sha256").update(session).digest("base64url");

export function forgetForTests() {
  delete shared.kerbscopeTokens;
}

/** When the token ends, as it says itself. The API checks the signature. Here it only decides how long we keep it. */
function endOf(token: string): number {
  try {
    const { exp } = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
    return Number.isFinite(exp) ? exp * 1_000 : 0;
  } catch {
    return 0;
  }
}

/** The kept token of this session, or a new one. Calls at the same moment for one session wait for one answer. */
export async function tokenFor(
  session: string,
  ask: () => Promise<string | undefined>,
): Promise<string | undefined> {
  const { kept, asked } = store();
  const code = codeOf(session);
  const known = kept.get(code);
  if (known && Date.now() < known.until - SPARE_MS) return known.token;
  kept.delete(code);
  const waiting = asked.get(code);
  if (waiting) return waiting;

  const answer = ask();
  asked.set(code, answer);
  try {
    const token = await answer;
    // Not when the person signed out while we waited.
    if (token && asked.get(code) === answer && endOf(token) - SPARE_MS > Date.now()) {
      if (kept.size >= MOST) kept.delete(kept.keys().next().value!);
      kept.set(code, { token, until: endOf(token) });
    }
    return token;
  } finally {
    if (asked.get(code) === answer) asked.delete(code);
  }
}

export function forgetToken(session: string) {
  const code = codeOf(session);
  store().kept.delete(code);
  store().asked.delete(code);
}
