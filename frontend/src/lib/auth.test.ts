// @vitest-environment node
import { backendCredentials, isAboutPerson } from "./auth";

const personToken = vi.hoisted(() => vi.fn<() => Promise<string | undefined>>());
vi.mock("@/lib/signIn/neon", () => ({ personToken }));

const SAVED = "/api/v1/cases/save-car";
/** What the pages call today (src/lib/api/allowed.ts), and a few that only look like a person's own. */
const OPEN = [
  "/api/v1/vehicles/sample-cars",
  "/api/v1/vehicles/audit",
  "/api/v1/assistant/run",
  "/api/v1/assistant/stream",
  "/api/v1/assistant/ratings",
  "/api/v1/verifiers/quote-check",
  "/api/v1/verifiers/cra-window",
  "/api/v1/finance/check",
  "/api/v1/casesx",
  "/v1/cases/save-car",
];

afterEach(() => {
  vi.unstubAllEnvs();
  personToken.mockReset();
});

describe("backendCredentials with sign-in off", () => {
  it("stands DEV_USER in for a signed-in user outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_USER", "dev-user");
    expect(await backendCredentials(SAVED)).toEqual({ "X-Dev-User": "dev-user" });
    expect(await backendCredentials("/api/v1/vehicles/audit")).toEqual({});
  });

  it("signs nobody in when DEV_USER is unset", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DEV_USER", "");
    expect(await backendCredentials(SAVED)).toEqual({});
  });

  it("fails closed in production, whatever DEV_USER says", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DEV_USER", "dev-user");
    expect(await backendCredentials(SAVED)).toEqual({});
    expect(personToken).not.toHaveBeenCalled();
  });
});

describe("backendCredentials with sign-in on", () => {
  beforeEach(() => {
    vi.stubEnv("SIGN_IN", "on");
    vi.stubEnv("DEV_USER", "dev-user");
  });

  it.each([SAVED, "/api/v1/cases", "/api/v1/account", "/api/v1/account/delete"])(
    "sends the token with %s",
    async (path) => {
      personToken.mockResolvedValue("a.b.c");
      expect(isAboutPerson(path)).toBe(true);
      expect(await backendCredentials(path)).toEqual({ Authorization: "Bearer a.b.c" });
    },
  );

  it("sends nothing when nobody is signed in", async () => {
    personToken.mockResolvedValue(undefined);
    expect(await backendCredentials(SAVED)).toEqual({});
  });

  it.each(OPEN)("does not even ask who it is for %s", async (path) => {
    personToken.mockReturnValue(new Promise(() => {}));
    expect(await backendCredentials(path)).toEqual({});
    expect(personToken).not.toHaveBeenCalled();
  });
});
