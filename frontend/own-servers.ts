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
    });
    sent.on("error", failed);
    sent.end(body);
  });
}

/** Our own copy of the built server, and everything that it prints. */
export async function startWeb(env: Record<string, string> = {}) {
  const port = await freePort();
  let output = "";
  const web = spawn("node", [".next/standalone/server.js"], {
    env: {
      NODE_ENV: "production",
      PATH: process.env.PATH,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NEXT_TELEMETRY_DISABLED: "1",
      ...env,
    },
  });
  web.stdout.on("data", (part) => (output += part));
  web.stderr.on("data", (part) => (output += part));
  return { port, output: () => output, stop: () => web.kill() };
}
