// Keys as files, the way a container gets secrets (#273): the file name is the variable's name and the text
// is its value. It follows the rules of the API's provider (AddKeyPerFile in Program.cs): a file wins over
// the environment, an empty file counts as no value, and names that start with "." or "ignore." are skipped.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type Env = Record<string, string | undefined>;

export function loadSecrets(env: Env, folder = env.SECRETS_DIRECTORY || "/run/secrets") {
  // The ignore comments stop the build copying the whole project into the server, because the folder is
  // only known when it runs (https://nextjs.org/docs/app/api-reference/turbopack).
  let names: string[];
  try {
    names = readdirSync(/*turbopackIgnore: true*/ folder);
  } catch (error) {
    // No folder is the normal case outside a container. Any other fault stops the server.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }

  for (const name of names) {
    if (name.startsWith(".") || name.startsWith("ignore.")) continue;
    const path = join(/*turbopackIgnore: true*/ folder, name);
    if (statSync(/*turbopackIgnore: true*/ path).isDirectory()) continue;
    env[name] = readFileSync(/*turbopackIgnore: true*/ path, "utf8").replace(/\r?\n$/, "");
  }
}
