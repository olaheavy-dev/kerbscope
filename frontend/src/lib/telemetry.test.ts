// @vitest-environment node
import { readdirSync } from "node:fs";
import { type Context, ROOT_CONTEXT, SpanKind, TraceFlags, trace } from "@opentelemetry/api";
import { AlwaysOnSampler, SamplingDecision } from "@opentelemetry/sdk-trace-base";
import type { ReadableSpan, Span } from "@opentelemetry/sdk-trace-base";
import { KeepOurPaths, keepOurPaths, SkipHealthChecks, telemetryConfig } from "./telemetry";

function decide(
  sampler: { shouldSample: SkipHealthChecks["shouldSample"] },
  target: string,
  context: Context = ROOT_CONTEXT,
) {
  return sampler.shouldSample(
    context,
    "0af7651916cd43dd8448eb211c80319c",
    "GET",
    SpanKind.SERVER,
    { "http.method": "GET", "http.target": target },
    [],
  ).decision;
}

describe("telemetry", () => {
  it("leaves out health checks and keeps everything else", () => {
    const sampler = telemetryConfig({}).traceSampler as SkipHealthChecks;
    expect(decide(sampler, "/health/live")).toBe(SamplingDecision.NOT_RECORD);
    expect(decide(sampler, "/api/health/ready")).toBe(SamplingDecision.NOT_RECORD);
    expect(decide(sampler, "/")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide(sampler, "/api/v1/me")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide(sampler, "/healthy-recipes")).toBe(SamplingDecision.RECORD_AND_SAMPLED);
    expect(decide(new SkipHealthChecks(new AlwaysOnSampler()), "/health/live")).toBe(
      SamplingDecision.NOT_RECORD,
    );
  });

  it("leaves out health checks whose caller sampled them", () => {
    // A probe from an instrumented load balancer or monitor arrives with a sampled traceparent.
    const sampledCaller = trace.setSpanContext(ROOT_CONTEXT, {
      traceId: "4bf92f3577b34da6a3ce929d0e0e4736",
      spanId: "00f067aa0ba902b7",
      traceFlags: TraceFlags.SAMPLED,
      isRemote: true,
    });
    const sampler = telemetryConfig({}).traceSampler as SkipHealthChecks;
    expect(decide(sampler, "/health/live", sampledCaller)).toBe(SamplingDecision.NOT_RECORD);
    expect(decide(sampler, "/api/v1/me", sampledCaller)).toBe(SamplingDecision.RECORD_AND_SAMPLED);
  });

  it("sends the trace context to the backend and nowhere else", () => {
    const fetch = (env: Record<string, string>) =>
      telemetryConfig(env).instrumentationConfig?.fetch;
    expect(fetch({ API_BASE_URL: "http://api:8000" })?.propagateContextUrls).toEqual([
      "http://api:8000/",
    ]);
    expect(fetch({ API_BASE_URL: "https://api.example.com/base/" })?.propagateContextUrls).toEqual([
      "https://api.example.com/base/",
    ]);
    expect(fetch({})?.propagateContextUrls).toEqual([]);
  });

  it("names the service web unless OTEL_SERVICE_NAME says otherwise", () => {
    expect(telemetryConfig({}).serviceName).toBe("web");
    expect(telemetryConfig({ OTEL_SERVICE_NAME: "course-lens-web" }).serviceName).toBe(
      "course-lens-web",
    );
  });

  it.each([
    "/",
    "GET /about",
    "POST /_not-found",
    "executing api route (app) /api/[...path]",
    "fetch POST http://api:8000/v1/vehicles/audit",
    "/api/v1/assistant/stream",
    "BaseServer.handleRequest",
  ])("keeps a path of ours: %s", (text) => {
    expect(keepOurPaths(text)).toBe(text);
  });

  it("knows every page that this website has", () => {
    const pages = readdirSync("src/app", { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("page.tsx"))
      .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);
    expect(pages.length).toBeGreaterThan(3);
    for (const page of pages) expect(keepOurPaths(page)).toBe(page);
  });

  it.each([
    ["/MK15CLI", "/{redacted}"],
    ["/about/MK15%20CLI", "/{redacted}"],
    ["//MK15CLI", "/{redacted}"],
    ["/about?reg=MK15CLI", "/about"],
    ["/cases/MK15CLI/card", "/{redacted}"],
    ["RSC GET /mk15cli", "RSC GET /{redacted}"],
    ["GET /v1/vehicles/MK15 CLI", "GET /{redacted}"],
    [
      "fetch GET http://api:8000/v1/vehicles/sample-cars?reg=MK15CLI",
      "fetch GET http://api:8000/v1/vehicles/sample-cars",
    ],
    ["http://api:8000/MK15CLI#MK15CLI", "http://api:8000/{redacted}"],
  ])("replaces any other path: %s", (text, kept) => {
    expect(keepOurPaths(text)).toBe(kept);
  });

  it("takes paths, error text and the caller's trace state out of all that a span holds", () => {
    const context = { traceState: {} as unknown };
    const span = {
      name: "GET /MK15CLI",
      spanContext: () => context,
      attributes: { "http.target": "http://MK15CLI", "next.rsc": false, list: ["/MK15CLI"] },
      status: { code: 2, message: "no car at /MK15CLI" },
      events: [
        {
          name: "exception",
          attributes: {
            "exception.type": "Error",
            "exception.message": "no MK15CLI",
            "exception.stacktrace": "Error: no MK15CLI",
          },
        },
      ],
      links: [{ attributes: { from: "/MK15CLI" } }],
    };
    const step = new KeepOurPaths();

    step.onStart(span as unknown as Span);
    expect(context.traceState).toBeUndefined();
    step.onEnd(span as unknown as ReadableSpan);

    expect(span).toMatchObject({
      name: "GET /{redacted}",
      attributes: { "http.target": "/{redacted}", "next.rsc": false, list: ["/{redacted}"] },
      events: [{ attributes: { "exception.type": "Error" } }],
      links: [{ attributes: { from: "/{redacted}" } }],
    });
    expect(JSON.stringify(span)).not.toContain("MK15CLI");
  });

  it("passes on the trace to the API, without baggage", () => {
    expect(telemetryConfig({}).propagators).toEqual(["tracecontext"]);
  });
});
