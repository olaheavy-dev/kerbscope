import { afterEach, expect, it, vi } from "vitest";
import { car, motTest } from "@/lib/reportCard/testing/cars";
import { fetchVehicleAudit, runAssistant, runAssistantStream } from "./auditClient";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

afterEach(() => vi.unstubAllGlobals());

const question = { message: "What did the MOT say?", registrationNumber: "YP17KRI" };

it.each([404, 405])("retries a missing stream (%i) once with the same question", async (status) => {
  const answer = { summary: "Test answer", draftLetter: null };
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status }))
    .mockResolvedValueOnce(Response.json(answer));
  vi.stubGlobal("fetch", send);
  const controller = new AbortController();
  const { signal } = controller;
  await expect(runAssistantStream(question, {}, signal)).resolves.toEqual(answer);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith(
    "/api/v1/assistant/run",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ dealerLetter: false, recallQuestion: false, ...question }),
    }),
  );
  controller.abort();
  expect(send.mock.calls[1]?.[1].signal.aborted).toBe(true);
});

it("keeps private server details out of a failed retry", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(Response.json({ error: "private details" }, { status: 503 })),
  );
  await expect(runAssistantStream(question)).rejects.toMatchObject({
    status: 503,
    message: "Kerbscope could not answer just now. Your car checks are not affected.",
  });
});

it("reads the final answer even without an empty line at the end", async () => {
  const body = 'event: final-result\r\ndata: {"summary":"Test answer"}';
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(new Response(body, { headers: { "Content-Type": "text/event-stream" } })),
  );
  await expect(runAssistantStream(question)).resolves.toEqual({ summary: "Test answer" });
});

it.each([
  [
    { errors: { registrationNumber: ["Check the plate", "Second error"] }, title: "Invalid" },
    "Check the plate",
  ],
  [{ errors: {}, title: "Check the number" }, "Check the number"],
] as const)("uses the most specific car check error in %j", async (payload, message) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(payload, { status: 400 })));
  await expect(fetchVehicleAudit("YP17KRI")).rejects.toMatchObject({ status: 400, message });
});

it("rejects an empty car check instead of handing the page an absent record", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
  await expect(fetchVehicleAudit("YP17KRI")).rejects.toMatchObject({ status: 502 });
});

it("keeps a plain text server failure out of a car check", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("internal", { status: 503 })));
  await expect(fetchVehicleAudit("YP17KRI")).rejects.toMatchObject({
    status: 503,
    message: "We could not check this car just now. Try again in a few minutes.",
  });
});

it("gives a refusal without words, such as a question that is too large, the title and the line", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => new Response(null, { status: 413 })),
  );
  const failure = {
    title: "Kerbscope could not answer just now.",
    line: "Your car checks are not affected.",
  };
  await expect(runAssistant({ message: "Hi" })).rejects.toMatchObject({ status: 413, failure });
  await expect(runAssistantStream({ message: "Hi" })).rejects.toMatchObject({ failure });
});

it("reads integer strings without turning absent dates into values", async () => {
  const record = car();
  const send = vi.fn().mockResolvedValue(
    Response.json({
      ...record,
      vehicle: { ...record.vehicle, yearOfManufacture: "2017", taxDueDate: undefined },
      motHistory: [{ ...motTest("2025-01-01"), odometerMiles: "42000" }],
    }),
  );
  vi.stubGlobal("fetch", send);
  const result = await fetchVehicleAudit("YP17KRI");
  expect(result.vehicle.yearOfManufacture).toBe(2017);
  expect(result.vehicle.taxDueDate).toBeNull();
  expect(result.motHistory[0]?.odometerMiles).toBe(42000);
  expect(send).toHaveBeenCalledWith(
    "/api/v1/vehicles/audit",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ registrationNumber: "YP17KRI" }),
    }),
  );
});

it.each(["", null, "1.7", "not a count"])(
  "does not invent a mileage for %j",
  async (odometerMiles) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          ...car(),
          motHistory: [{ ...motTest("2025-01-01"), odometerMiles }],
        }),
      ),
    );
    await expect(fetchVehicleAudit("YP17KRI")).rejects.toThrow("Invalid count");
  },
);

it("does not return an absent answer on a successful empty response", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
  await expect(runAssistant(question)).rejects.toMatchObject({ status: 502 });
});
