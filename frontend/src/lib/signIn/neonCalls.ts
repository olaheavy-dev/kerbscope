import "server-only";

// Limits on our calls to Neon (#567). Each visitor has a number of calls in an hour, and another number for new
// tokens (#585), so signing in cannot use up what keeps people signed in. All kinds together: few calls are open at
// once, and a call that takes too long really ends. All of it is in this server's memory.
import { AsyncLocalStorage } from "node:async_hooks";

/** The package has no time limit of its own. A person waits for this one. */
export const PATIENCE_MS = 8_000;
/** Calls to Neon that are open at once. More are refused at once, so a slow Neon cannot fill our server. */
export const MOST_OPEN = 20;
/** The same for one visitor, so nobody can take all of them. People in one office can count as one visitor. */
export const MOST_OPEN_EACH = 8;
const HOUR_MS = 3_600_000;
/** Over this, the visitor who came first is forgotten. */
const MOST_VISITORS = 10_000;

/** Neon did not answer, or answered with a fault of its own. */
export class SignInUnavailable extends Error {}
/** Too many calls are open. For a person it is the same as a Neon that is away. */
export class TooManyOpen extends SignInUnavailable {}
/** This visitor asked too often. */
export class TooManyTries extends Error {}

/** We refused the call ourselves, so nothing went to Neon. */
export const isNeverSent = (error: unknown) =>
  error instanceof TooManyOpen || error instanceof TooManyTries;

/** "token" is a new token for a person who is signed in. "sign-in" is every other call. */
export type CallKind = "sign-in" | "token";

type Shared = {
  open: number;
  openFor: Map<string, number>;
  tries: Record<CallKind, Map<string, number[]>>;
  signal: AsyncLocalStorage<AbortSignal>;
};
// Next.js builds each route apart, each with its own copy of this file. All of them count together.
const everywhere = globalThis as { kerbscopeNeonCalls?: Shared };

function shared(): Shared {
  if (everywhere.kerbscopeNeonCalls) return everywhere.kerbscopeNeonCalls;
  const signal = new AsyncLocalStorage<AbortSignal>();
  // @neon/auth 0.9.0 takes no signal and no fetch of our own. It uses the global one, so that one adds the signal,
  // and only inside `callNeon`: any other fetch goes on as it was.
  const plain = globalThis.fetch;
  globalThis.fetch = Object.assign((...[input, init]: Parameters<typeof fetch>) => {
    const ours = signal.getStore();
    if (!ours) return plain(input, init);
    const both = init?.signal ? AbortSignal.any([ours, init.signal]) : ours;
    return plain(input, { ...init, signal: both });
  }, plain);
  return (everywhere.kerbscopeNeonCalls = {
    open: 0,
    openFor: new Map(),
    tries: { "sign-in": new Map(), token: new Map() },
    signal,
  });
}

export function forgetForTests() {
  for (const tries of Object.values(everywhere.kerbscopeNeonCalls?.tries ?? {})) tries.clear();
}

export const openCalls = () => shared().open;

function countTry(kind: CallKind, visitor: string, most: number) {
  const tries = shared().tries[kind];
  const now = Date.now();
  const lately = (tries.get(visitor) ?? []).filter((at) => at <= now && now - at < HOUR_MS);
  if (lately.length >= most) throw new TooManyTries();
  tries.delete(visitor);
  if (tries.size >= MOST_VISITORS) tries.delete(tries.keys().next().value!);
  tries.set(visitor, [...lately, now]);
}

/** Makes a call for this visitor, or throws one of the errors above. It never waits longer than PATIENCE_MS. */
export async function callNeon<Value>(
  kind: CallKind,
  from: string | undefined,
  mostInHour: number,
  call: () => Promise<Value>,
): Promise<Value> {
  const calls = shared();
  const visitor = from ?? "shared";
  const theirs = calls.openFor.get(visitor) ?? 0;
  if (calls.open >= MOST_OPEN || theirs >= MOST_OPEN_EACH) throw new TooManyOpen();
  countTry(kind, visitor, mostInHour);
  const end = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, refuse) => {
    timer = setTimeout(() => {
      end.abort();
      refuse(new SignInUnavailable());
    }, PATIENCE_MS);
  });
  calls.open += 1;
  calls.openFor.set(visitor, theirs + 1);
  try {
    return await Promise.race([calls.signal.run(end.signal, call), late]);
  } catch {
    // Never the package's own error: it can hold an address.
    throw new SignInUnavailable();
  } finally {
    clearTimeout(timer);
    calls.open -= 1;
    const left = calls.openFor.get(visitor)! - 1;
    if (left > 0) calls.openFor.set(visitor, left);
    else calls.openFor.delete(visitor);
  }
}
