// @vitest-environment node
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { loadSecrets, secretsFolder } from "./secrets";

// Every value here is made up (#273).
const MARKER = "made-up-marker-7f3a";

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "kerbscope-secrets-"));
});

afterEach(() => {
  chmodSync(folder, 0o700);
  rmSync(folder, { recursive: true });
  vi.restoreAllMocks();
});

function secret(name: string, content: string) {
  writeFileSync(join(folder, name), content);
}

describe("secrets from files", () => {
  it.each(["", "\n", "\r\n"])("reads a key, and removes the line break %j at its end", (end) => {
    secret("SOME_KEY", MARKER + end);
    const env: Record<string, string> = {};

    loadSecrets(env, folder);

    expect(env).toEqual({ SOME_KEY: MARKER });
  });

  it("lets a file win over the environment, and an empty file counts as no key", () => {
    secret("SOME_KEY", "from-the-file");
    secret("OTHER_KEY", "");
    const env = { SOME_KEY: "from-the-environment", OTHER_KEY: "from-the-environment" };

    loadSecrets(env, folder);

    expect(env).toEqual({ SOME_KEY: "from-the-file", OTHER_KEY: "" });
  });

  it("skips hidden files, ignored files and folders", () => {
    secret(".HIDDEN", MARKER);
    secret("ignore.IGNORED", MARKER);
    mkdirSync(join(folder, "FOLDER"));
    const env = {};

    loadSecrets(env, folder);

    expect(env).toEqual({});
  });

  it("does nothing when there is no folder", () => {
    const env = {};

    loadSecrets(env, join(folder, "not-there"));

    expect(env).toEqual({});
  });

  // Root reads every folder, and Windows has no such modes.
  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "stops when the folder cannot be read",
    () => {
      chmodSync(folder, 0o000);

      expect(() => loadSecrets({}, folder)).toThrow("EACCES");
    },
  );

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "stops when one file cannot be read",
    () => {
      secret("SOME_KEY", MARKER);
      chmodSync(join(folder, "SOME_KEY"), 0o000);

      expect(() => loadSecrets({}, folder)).toThrow("EACCES");
    },
  );

  it("drops a byte order mark, as the API does", () => {
    secret("SOME_KEY", `\uFEFF${MARKER}\n`);
    const env: Record<string, string> = {};

    loadSecrets(env, folder);

    expect(env.SOME_KEY).toBe(MARKER);
  });

  it.each([
    [undefined, "/run/secrets"],
    ["", "/run/secrets"],
    ["/somewhere/else", "/somewhere/else"],
  ])("uses the folder %j as %s", (setting, expected) => {
    expect(secretsFolder({ SECRETS_DIRECTORY: setting })).toBe(expected);
  });

  it("takes the folder from SECRETS_DIRECTORY", () => {
    secret("SOME_KEY", MARKER);
    const env: Record<string, string> = { SECRETS_DIRECTORY: folder };

    loadSecrets(env);

    expect(env.SOME_KEY).toBe(MARKER);
  });

  it("writes no value to the log", () => {
    const written = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    secret("SOME_KEY", MARKER);

    loadSecrets({}, folder);

    for (const spy of written) expect(spy).not.toHaveBeenCalled();
  });
});
