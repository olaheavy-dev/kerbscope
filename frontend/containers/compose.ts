// Docker Compose for the containers test. Its own project name keeps it away from `docker compose up`
// and its database, because the test removes its project, with the volume, when it ends.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const ROOT = resolve(__dirname, "..", "..");

export const PROJECT = process.env.KERBSCOPE_CONTAINERS_PROJECT || "kerbscope-containers";
export const WEB_PORT = process.env.KERBSCOPE_CONTAINERS_PORT || "3180";

export function compose(...args: string[]) {
  return composeWithin(undefined, ...args);
}

/** As `compose`, but the command is stopped, and fails, after this many milliseconds. */
export function composeWithin(timeout: number | undefined, ...args: string[]) {
  return execFileSync("docker", ["compose", "-p", PROJECT, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    timeout,
    killSignal: "SIGKILL",
    // The shell wins over Compose's own settings files, so this computer's settings do not change the test.
    env: {
      ...process.env,
      WEB_PORT,
      API_BASE_URL: "http://api:8080",
      CSP_CONNECT_SRC: "",
      KERBSCOPE_ENVIRONMENT: "Testing",
    },
  });
}
