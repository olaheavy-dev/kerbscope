// Keys as files, the way a container gets secrets (#273): the file name is the variable's name and the text
// is its value. As in the API (Program.cs), a file wins over the environment, an empty file counts as no
// value, names that start with "." or "ignore." are skipped, an empty folder setting counts as no setting,
// and a byte order mark is dropped. One line break at the end is removed, Linux or Windows. The API removes
// only the Linux one there and trims its keys afterwards.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

type Env = Record<string, string | undefined>;

export function secretsFolder(env: Env) {
  return env.SECRETS_DIRECTORY || "/run/secrets";
}

export function loadSecrets(env: Env, folder = secretsFolder(env)) {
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
    let text: string;
    try {
      text = readFileSync(/*turbopackIgnore: true*/ path, "utf8");
    } catch (error) {
      // A folder is skipped. It is read rather than checked first, so nothing can change in between.
      if ((error as NodeJS.ErrnoException).code === "EISDIR") continue;
      throw error;
    }
    env[name] = text.replace(/^\uFEFF/, "").replace(/\r?\n$/, "");
  }
}
