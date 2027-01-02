// The journeys start the built API and do not build it, so a direct `playwright test` could test an old one.
// The build of Kerbscope.Api writes the fingerprint of each file that it was made from (Kerbscope.Api.csproj), and
// this stops when the files are not those (#490). As for the pages (build.mts), contents and not file times.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, posix, sep } from "node:path";

export const STALE_API =
  "Build the API first: its code is newer than the build. Run dotnet build backend/Kerbscope.slnx -c Release.";

const API = "backend/src/Kerbscope.Api";
export const STAMP = `${API}/bin/Release/net11.0/source-stamp.txt`;

// The same files as the target "ReadSourceStamp" in Kerbscope.Api.csproj. When the two differ, the journeys stop.
const FOLDERS: [folder: string, files: RegExp][] = [
  ["backend/src", /\.(cs|csproj|json)$/],
  ["backend/data", /\.(md|csv|json)$/],
];
const SINGLE = ["global.json", "backend/Directory.Build.props"];
const NOT_BUILT =
  /(^|\/)(\.|(bin|obj)\/)|^backend\/src\/Kerbscope\.AppHost\/|\/launchSettings\.json$/;

function sources(root: string): string[] {
  const found = FOLDERS.flatMap(([folder, files]) =>
    readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && files.test(entry.name))
      .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1))
      .map((file) => file.split(sep).join("/")),
  );
  return [...SINGLE, ...found].filter((file) => !NOT_BUILT.test(file)).sort();
}

const hashOf = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

export function isApiCurrent(root: string): boolean {
  const stamp = join(root, STAMP);
  if (!existsSync(stamp)) return false;
  const built = new Map(
    readFileSync(stamp, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const space = line.indexOf(" ");
        const file = posix.join(API, line.slice(space + 1).replaceAll("\\", "/"));
        return [file, line.slice(0, space).toLowerCase()];
      }),
  );
  const now = sources(root);
  return (
    now.length === built.size && now.every((file) => built.get(file) === hashOf(join(root, file)))
  );
}

if (import.meta.main && !isApiCurrent(join(process.cwd(), ".."))) {
  console.error(STALE_API);
  process.exitCode = 1;
}
