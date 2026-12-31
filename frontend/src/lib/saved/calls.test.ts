import { deleteCar, listCars, saveAnswers, saveCar } from "./calls";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const fetched = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetched));
afterEach(() => vi.unstubAllGlobals());
const reply = (status: number, body?: unknown) =>
  fetched.mockResolvedValue(
    body === undefined ? new Response(null, { status }) : Response.json(body, { status }),
  );

it("names the car in the body, and never in the address", async () => {
  reply(200, { keptEarlier: true });
  expect(await saveCar("YP17KRI")).toEqual({ kind: "done", data: { keptEarlier: true } });
  const [address, init] = fetched.mock.calls.at(-1)!;
  expect(address).toBe("/api/v1/cases/save-car");
  expect(init!.body).toBe('{"registrationNumber":"YP17KRI"}');
  reply(204);
  expect(await deleteCar("YP17KRI")).toEqual({ kind: "done", data: null });
  expect(fetched.mock.calls.at(-1)![0]).toBe("/api/v1/cases/delete-car");
});

it("knows signed out, a limit in the API's words, and a failure in ours", async () => {
  const failed = "Could not save just now. Try again.";
  const full = "You can keep up to 50 cars. Delete one to save another.";
  reply(401, { title: "Unauthorized" });
  expect(await saveCar("YP17KRI")).toEqual({ kind: "signed-out" });
  reply(409, { code: "too-many-cars", error: full });
  expect(await saveCar("YP17KRI")).toEqual({ kind: "refused", words: full, status: 409 });
  for (const [status, body] of [
    [400, { title: "One or more validation errors occurred." }],
    [413, undefined],
    [503, { title: "Service Unavailable", detail: "Sign-in is not available right now." }],
    [500, { error: "Npgsql.Exception" }],
  ] as const) {
    reply(status, body);
    expect(await saveAnswers("id", []), `${status}`).toEqual({
      kind: "refused",
      words: failed,
      status,
    });
  }
  fetched.mockRejectedValue(new TypeError("Failed to fetch"));
  expect(await saveCar("YP17KRI")).toEqual({ kind: "refused", words: failed, status: 0 });
});

it("reads the counts as numbers, and a broken list is no empty list", async () => {
  reply(200, { cars: [], hasMore: false, answersWithNoCar: "3" });
  expect(await listCars()).toMatchObject({ kind: "done", data: { answersWithNoCar: 3 } });
  reply(200);
  expect(await listCars()).toMatchObject({
    kind: "refused",
    words: "Could not load that just now. Try again.",
  });
});
