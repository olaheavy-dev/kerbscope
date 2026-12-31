import { spawn } from "node:child_process";
import { createServer, request, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";

// For tests that start their own copy of a server, to read what it prints or to break what stands behind it.

export async function listen(handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { server, port: (server.address() as AddressInfo).port };
}

export async function freePort() {
  const { server, port } = await listen(() => {});
  await new Promise((done) => server.close(done));
  return port;
}

export type Call = { method?: string; headers?: Record<string, string>; body?: string };

/** A request with its path sent exactly as written, which `fetch` would tidy first. */
export function send(port: number, path: string, { method = "GET", headers, body }: Call = {}) {
  return new Promise<number>((done, failed) => {
    const sent = request({ host: "127.0.0.1", port, path, method, headers }, (reply) => {
      reply.resume();
      reply.on("end", () => done(reply.statusCode ?? 0));
      // A reply that has begun and is then cut gives its error here, and not on the request.
      reply.on("error", failed);
    });
    sent.on("error", failed);
    sent.end(body);
  });
}

/**
 * Starts a server that ends when we call `stop`, and also when this process ends in any way: then the pipe to `cat`
 * closes. The `trap` keeps the shell alive for that when a person presses Ctrl-C. A polite `kill()` is not enough, because Next.js first waits for each open answer, and one can stay open.
 */
export function startOwn(command: string[], env: Record<string, string | undefined>) {
  let output = "";
  const own = spawn("sh", ["-c", 'trap "" INT; "$@" & cat; kill -9 $!', "sh", ...command], {
    env: { NODE_ENV: "production", PATH: process.env.PATH, ...env },
  });
  own.stdout.on("data", (part) => (output += part));
  own.stderr.on("data", (part) => (output += part));
  return {
    output: () => output,
    stop: () => void own.stdin.end(),
    /** Nobody reads its log any more. */
    closeOutput: () => {
      own.stdout.destroy();
      own.stderr.destroy();
    },
  };
}

type Settings = Record<string, string>;

/** Our own copy of the built server, and everything that it prints. A setting can need the server's own address. */
export async function startWeb(settings: Settings | ((origin: string) => Settings) = {}) {
  const port = await freePort();
  const { NODE_OPTIONS = "", ...env } =
    typeof settings === "function" ? settings(`http://127.0.0.1:${port}`) : settings;
  const web = startOwn(["node", ".next/standalone/server.js"], {
    PORT: String(port),
    // Next.js calls this computer "localhost" in an address. With 127.0.0.1 here, a rewrite in src/proxy.ts looks
    // like another website, and the request goes through the server twice. With 0.0.0.0, as in production, it does not.
    HOSTNAME: "localhost",
    // "localhost" is 127.0.0.1 then, where the tests ask. A test can add an option of its own.
    NODE_OPTIONS: `--dns-result-order=ipv4first ${NODE_OPTIONS}`.trim(),
    NEXT_TELEMETRY_DISABLED: "1",
    ...env,
  });
  return { port, ...web };
}

/** Our own copy of the built API with its made-up cars, for a journey that needs other settings than the shared one. */
export async function startApi(settings: Settings) {
  const port = await freePort();
  const api = startOwn(
    ["dotnet", "../backend/src/Kerbscope.Api/bin/Release/net11.0/Kerbscope.Api.dll"],
    // None of this computer's settings, as in playwright.journeys.config.ts.
    {
      NODE_ENV: "test",
      HOME: process.env.HOME,
      ...(process.env.DOTNET_ROOT ? { DOTNET_ROOT: process.env.DOTNET_ROOT } : {}),
      ASPNETCORE_ENVIRONMENT: "Testing",
      ASPNETCORE_URLS: `http://127.0.0.1:${port}`,
      ...settings,
    },
  );
  return { port, ...api };
}
