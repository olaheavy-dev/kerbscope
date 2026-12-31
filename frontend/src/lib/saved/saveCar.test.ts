// @vitest-environment node
import { POST } from "@/app/api/[...path]/route";

// Our web server adds our short answer to a car that a person saves, and takes nothing else from the browser (#586).

const forgetPersonToken = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("@/lib/signIn/neon", () => ({
  personToken: async () => "a.b.c",
  accountCode: async () => "a",
  forgetPersonToken,
}));

const SITE = "https://www.example.com";
const AUDIT = {
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA",
    motStatus: "Valid",
    taxStatus: "Taxed",
    yearOfManufacture: 2017,
  },
  motHistory: [
    {
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 40_000,
      odometerAvailable: true,
      expiryDate: "2099-03-13",
      defects: [
        { severity: "ADVISORY", text: "One." },
        { severity: "ADVISORY", text: "Two." },
      ],
    },
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezReason: "",
    clockingFlags: [],
    averageAnnualMiles: 1,
  },
};

const fetched = vi.fn<typeof fetch>();
const calls: {
  path: string;
  body: unknown;
  token: string | null;
  visitor: string | null;
  isForSave: boolean;
}[] = [];
let audit: () => Response;

beforeEach(() => {
  calls.length = 0;
  audit = () => Response.json(AUDIT);
  vi.stubEnv("SIGN_IN", "on");
  vi.stubEnv("SITE_ORIGIN", SITE);
  vi.stubEnv("API_BASE_URL", "http://api.test/base");
  vi.stubGlobal("fetch", fetched);
  fetched.mockReset().mockImplementation(async (address, init) => {
    const path = new URL(String(address)).pathname;
    const headers = new Headers(init?.headers);
    calls.push({
      path,
      body: await new Response(init?.body).json(),
      token: headers.get("authorization"),
      visitor: headers.get("x-kerbscope-visitor"),
      isForSave: headers.has("x-kerbscope-for-save"),
    });
    return path.endsWith("/audit") ? audit() : Response.json({ keptEarlier: false });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function save(body: string) {
  const request = new Request(`${SITE}/api/v1/cases/save-car`, {
    method: "POST",
    headers: {
      origin: SITE,
      "content-type": "application/json",
      "x-forwarded-for": "192.0.2.1",
      "x-kerbscope-account": "a",
    },
    body,
  });
  return POST(request, {
    params: Promise.resolve({ path: ["v1", "cases", "save-car"] }),
  } as never);
}

it("works out the short answer itself, and drops the one from the browser", async () => {
  const sent = { registrationNumber: "YP17 KRI", shortAnswer: { code: "clear" }, make: "ROLLS" };
  expect((await save(JSON.stringify(sent))).status).toBe(200);
  expect(calls).toEqual([
    {
      path: "/base/v1/vehicles/audit",
      body: { registrationNumber: "YP17 KRI" },
      // Checking a car never says who is signed in, but it counts for this visitor.
      token: null,
      visitor: expect.stringMatching(/^[0-9a-f]{64}$/),
      // So the API counts it only when it has to look the car up.
      isForSave: true,
    },
    {
      path: "/base/v1/cases/save-car",
      body: {
        registrationNumber: "YP17 KRI",
        shortAnswer: { code: "items", count: 2 },
      },
      token: "Bearer a.b.c",
      visitor: calls[0]!.visitor,
      isForSave: false,
    },
  ]);
});

it("saves nothing when there is no check, because that would take an earlier answer away", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const words = { error: "We found no car with this number plate." };
  audit = () => Response.json(words, { status: 404 });
  const refused = await save('{"registrationNumber":"YP17 KRI"}');
  expect(refused.status).toBe(404);
  expect(await refused.json()).toEqual(words);

  for (const broken of [
    () => new Response("no", { status: 502 }),
    () => new Response(null, { status: 302, headers: { location: "http://x.test" } }),
    () => Response.json({ vehicle: null }),
    () => {
      throw new TypeError("fetch failed");
    },
  ]) {
    audit = broken;
    const failed = await save('{"registrationNumber":"YP17 KRI"}');
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ error: "Could not save just now. Try again." });
  }
  expect(calls.every(({ path }) => path.endsWith("/audit"))).toBe(true);
});

it.each(["", "no json", "null", "[]", "{}", '{"registrationNumber":7}', `"${"x".repeat(2_000)}"`])(
  "refuses a body without a number plate: %s",
  async (body) => {
    expect((await save(body)).status).toBe(400);
    expect(calls).toEqual([]);
  },
);
