import { setTimeout as wait } from "node:timers/promises";
import type { FullConfig } from "@playwright/test";

// Move the three ports together. The API has the largest offset.
export function browserPorts(input: string | undefined) {
  const web = input === undefined ? 3100 : Number(input);
  if (
    web < 1024 ||
    web > 65535 - 2001 ||
    !Number.isInteger(web) ||
    (input !== undefined && String(web) !== input)
  ) {
    throw new Error("Choose a whole number from 1024 to 63534 for E2E_PORT.");
  }
  return { web, page: web + 1, api: web + 2001 };
}

export const ports = browserPorts(process.env.E2E_PORT);
export const originFor = (port: number) => `http://127.0.0.1:${port}`;

export function portHint(port: number, reason: string) {
  return `Port ${port} ${reason}. Set E2E_PORT to another free starting port and try again.`;
}

function portError(port: number, reason: string) {
  const error = new Error(portHint(port, reason));
  error.stack = "";
  return error;
}

export async function checkServer(port: number, kind: "web" | "api") {
  const api = kind === "api";
  try {
    const response = await fetch(originFor(port) + (api ? "/health/live" : "/"), {
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (response.ok) {
      if (api) {
        const health = await response.json();
        if (
          health?.service === "kerbscope-api" &&
          health.status === "ok" &&
          health.providers?.dvla === "mock" &&
          health.providers?.dvsa === "mock"
        )
          return;
      } else if (/<title>Kerbscope: [^<]+<\/title>/.test(await response.text())) return;
    }
  } catch {
    // A redirect, timeout or unreadable reply also means the test must not open the page.
  }
  throw portError(
    port,
    api
      ? "did not answer as the Kerbscope sample API"
      : "did not answer as the Kerbscope home page",
  );
}

// Playwright can see an open socket before it reads the child process's output. If two
// worktrees race for the same port, only the winner prints its startup message. Never
// ask the server for a page until the process we launched has announced itself.
export async function verifyStarted(port: number, kind: "web" | "api", attempts = 100) {
  const marker = kind === "web" ? "KERBSCOPE_WEB_READY" : "KERBSCOPE_API_READY";
  for (let i = 0; i < attempts && !process.env[marker]; i++) await wait(50);
  if (!process.env[marker]) throw portError(port, "did not start in this worktree");
  delete process.env[marker];
  await checkServer(port, kind);
}

export default async function verifyServers(config: FullConfig) {
  const base = config.projects[0]?.use.baseURL;
  if (base === originFor(ports.page)) {
    await verifyStarted(ports.api, "api");
    await verifyStarted(ports.page, "web");
  } else if (base === originFor(ports.web)) {
    await verifyStarted(ports.web, "web");
  } else {
    throw new Error("The browser tests must point to the local Kerbscope server.");
  }
}
