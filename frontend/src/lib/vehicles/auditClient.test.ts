import { afterEach, expect, it, vi } from "vitest";
import { fetchVehicleAudit, runAssistantStream } from "./auditClient";

afterEach(() => vi.unstubAllGlobals());

const question = { message: "What did the MOT say?", registrationNumber: "YP17KRI" };

it.each([404, 405])("retries a missing stream (%i) once with the same question", async (status) => {
  const answer = { summary: "Test answer" };
  const send = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status }))
    .mockResolvedValueOnce(Response.json(answer));
  vi.stubGlobal("fetch", send);
  const { signal } = new AbortController();
  await expect(runAssistantStream(question, {}, signal)).resolves.toEqual(answer);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenLastCalledWith(
    "/api/v1/assistant/run",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(question),
      signal,
    }),
  );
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
