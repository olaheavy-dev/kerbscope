import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import { listen } from "./own-servers";

// A stand-in for Neon's sign-in service and for Google's page, for our own tests (#567). It runs on this computer,
// makes its own key at each start, and knows only made-up people at example.com. It sends no email: a test reads the
// link in `emails`. The calls and answers follow @neon/auth 0.9.0 and Better Auth 1.7. Nobody has compared them with
// the real service yet: that is a check by hand on a test branch, before accounts open.

const PREFIX = "__Secure-neon-auth";
const LINK_MS = 15 * 60_000;
const SESSION_MS = 7 * 24 * 3_600_000;
const TOKEN_SECONDS = 15 * 60;

type Session = { email: string; ends: number };
type Link = { email: string; challenge: string; back: string; wrong: string; ends: number };

const encoded = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

export async function startNeon() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const kid = randomUUID();
  /** Every link that was "sent", oldest first. */
  const emails: { to: string; link: string }[] = [];
  /** Every call from our web server, as "POST /sign-in/magic-link". */
  const calls: string[] = [];
  let hanging = 0;
  const links = new Map<string, Link>();
  const verifiers = new Map<string, { email: string; challenge: string }>();
  const sessions = new Map<string, Session>();
  const state = {
    /** "hang": never answers. A number: answers everything with this status. */
    mode: "up" as "up" | "hang" | number,
    /** Emails that it refuses, as for a person who may not sign in. */
    refused: [] as string[],
    person: "sam@example.com",
    /** The life of the cookie that a link needs. We do not know the real one. */
    challengeSeconds: LINK_MS / 1_000,
    /** A call that is answered only after this, such as "POST /sign-out". */
    slow: undefined as { call: string; until: Promise<void> } | undefined,
    /** It breaks right after it has made a new session, before the browser's next question. */
    breaksAfterSignIn: false,
    /** Addresses that it says are not addresses. */
    invalid: [] as string[],
  };

  const cookie = (name: string, value: string, seconds: number) =>
    `${PREFIX}.${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
  const cookieOf = (request: IncomingMessage, name: string) =>
    new RegExp(`${PREFIX.replace(".", "\\.")}\\.${name}=([^;]+)`).exec(
      request.headers.cookie ?? "",
    )?.[1];
  const idOf = (email: string) =>
    `00000000-0000-4000-8000-${Buffer.from(email).toString("hex").slice(0, 12).padEnd(12, "0")}`;

  function sessionOf(request: IncomingMessage) {
    const session = sessions.get(cookieOf(request, "session_token") ?? "");
    return session && session.ends > Date.now() ? session : undefined;
  }

  function sessionJson(token: string, { email, ends }: Session) {
    const day = new Date().toISOString();
    return {
      session: {
        id: randomUUID(),
        token,
        userId: idOf(email),
        expiresAt: new Date(ends).toISOString(),
        createdAt: day,
        updatedAt: day,
      },
      user: {
        id: idOf(email),
        email,
        name: "",
        emailVerified: true,
        createdAt: day,
        updatedAt: day,
      },
    };
  }

  function tokenFor(email: string) {
    const now = Math.floor(Date.now() / 1_000);
    const text = `${encoded({ alg: "EdDSA", kid })}.${encoded({
      sub: idOf(email),
      email,
      // Our API takes no token without it: Neon also signs one for a person who is not signed in.
      role: "authenticated",
      iat: now,
      exp: now + TOKEN_SECONDS,
      iss: origin,
      aud: origin,
      jti: randomUUID(),
    })}`;
    return `${text}.${sign(null, Buffer.from(text), privateKey).toString("base64url")}`;
  }

  const json = (reply: ServerResponse, status: number, body: unknown, set: string[] = []) =>
    void reply
      .writeHead(status, { "content-type": "application/json", "set-cookie": set })
      .end(JSON.stringify(body));
  const go = (reply: ServerResponse, address: string) =>
    void reply.writeHead(302, { location: address }).end();
  const withPart = (address: string, name: string, value: string) => {
    const url = new URL(address);
    url.searchParams.set(name, value);
    return url.href;
  };

  /** The person has shown who they are, so the browser goes back with a word that is good once. */
  function goBack(reply: ServerResponse, { email, challenge, back }: Link) {
    const verifier = randomUUID();
    verifiers.set(verifier, { email, challenge });
    go(reply, withPart(back, "neon_auth_session_verifier", verifier));
  }

  function newLink(body: Record<string, string>, email: string) {
    const code = randomUUID();
    const challenge = randomUUID();
    links.set(code, {
      email,
      challenge,
      back: body.callbackURL!,
      wrong: body.errorCallbackURL!,
      ends: Date.now() + LINK_MS,
    });
    return { code, set: [cookie("session_challenge", challenge, state.challengeSeconds)] };
  }

  const { server, port } = await listen(async (request, reply) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    const path = url.pathname.replace(/^\/auth/, "");
    const call = `${request.method} ${path}`;
    let text = "";
    for await (const part of request) text += part;
    // The browser goes to these two itself.
    const isBrowser = path === "/magic-link/verify" || path.startsWith("/google");
    if (!isBrowser) calls.push(call);
    if (state.mode === "hang") {
      hanging += 1;
      reply.on("close", () => (hanging -= 1));
      return;
    }
    if (state.slow?.call === call) await state.slow.until;
    if (typeof state.mode === "number")
      return json(reply, state.mode, { message: "broken", code: "BROKEN" });
    const body = text ? (JSON.parse(text) as Record<string, string>) : {};

    switch (call) {
      case "POST /sign-in/magic-link": {
        if (state.invalid.includes(body.email!))
          return json(reply, 400, {
            // Better Auth 1.7's own words.
            message: "[body.email] Invalid email address",
            code: "VALIDATION_ERROR",
          });
        if (state.refused.includes(body.email!))
          return json(reply, 400, { message: "refused", code: "USER_REFUSED" });
        const { code, set } = newLink(body, body.email!);
        emails.push({ to: body.email!, link: `${origin}/auth/magic-link/verify?token=${code}` });
        return json(reply, 200, { status: true }, set);
      }
      case "GET /magic-link/verify": {
        const code = url.searchParams.get("token") ?? "";
        const link = links.get(code);
        if (!link) return go(reply, `${origin}/auth/error`);
        const isOld = link.ends < Date.now();
        // A used link still knows where to go with its error, as the real address holds it.
        links.set(code, { ...link, ends: 0 });
        return isOld
          ? go(reply, withPart(link.wrong, "error", "INVALID_TOKEN"))
          : goBack(reply, link);
      }
      case "POST /sign-in/social": {
        const { code, set } = newLink(body, state.person);
        const address = `${origin}/google?state=${code}`;
        return json(reply, 200, { url: address, redirect: false }, set);
      }
      case "GET /google": {
        const code = url.searchParams.get("state");
        return void reply
          .writeHead(200, { "content-type": "text/html" })
          .end(
            `<!doctype html><title>Stand-in for Google</title><a href="/google/yes?state=${code}">Continue as ${state.person}</a> <a href="/google/no?state=${code}">Cancel</a>`,
          );
      }
      case "GET /google/yes":
      case "GET /google/no": {
        const link = links.get(url.searchParams.get("state") ?? "")!;
        return path === "/google/yes"
          ? goBack(reply, link)
          : go(reply, withPart(link.wrong, "error", "access_denied"));
      }
      case "GET /get-session": {
        const verifier = url.searchParams.get("neon_auth_session_verifier");
        if (verifier) {
          const known = verifiers.get(verifier);
          verifiers.delete(verifier);
          if (!known || known.challenge !== cookieOf(request, "session_challenge"))
            return json(reply, 400, { message: "no", code: "VERIFICATION_NOT_FOUND" });
          const token = randomUUID();
          const session = { email: known.email, ends: Date.now() + SESSION_MS };
          sessions.set(token, session);
          if (state.breaksAfterSignIn) state.mode = 500;
          return json(reply, 200, sessionJson(token, session), [
            cookie("session_token", token, SESSION_MS / 1_000),
            cookie("session_challenge", "", 0),
          ]);
        }
        const session = sessionOf(request);
        return json(
          reply,
          200,
          session ? sessionJson(cookieOf(request, "session_token")!, session) : null,
        );
      }
      case "GET /token": {
        const session = sessionOf(request);
        if (!session) return json(reply, 401, { message: "no", code: "UNAUTHORIZED" });
        return json(reply, 200, { token: tokenFor(session.email) });
      }
      case "POST /sign-out":
        sessions.delete(cookieOf(request, "session_token") ?? "");
        return json(reply, 200, { success: true }, [cookie("session_token", "", 0)]);
      case "GET /.well-known/jwks.json":
        return json(reply, 200, {
          keys: [{ ...publicKey.export({ format: "jwk" }), alg: "EdDSA", kid }],
        });
      default:
        return json(reply, 404, { message: "no such call" });
    }
  });
  const origin = `http://127.0.0.1:${port}`;

  return {
    /** What NEON_AUTH_BASE_URL gets. */
    url: `${origin}/auth`,
    emails,
    calls,
    /** Calls that wait for an answer and whose connection is still there. */
    hanging: () => hanging,
    state,
    /** As when 15 minutes have gone by. */
    endLinks: () => links.forEach((link) => (link.ends = 0)),
    endSessions: () => sessions.clear(),
    stop() {
      server.closeAllConnections();
      server.close();
    },
  };
}
