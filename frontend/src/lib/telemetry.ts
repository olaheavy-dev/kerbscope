/**
 * The frontend's OpenTelemetry settings (src/instrumentation.ts registers them), matching the
 * backend's: traces go over OTLP HTTP/protobuf to OTEL_EXPORTER_OTLP_ENDPOINT (traces at
 * /v1/traces) with OTEL_EXPORTER_OTLP_HEADERS, and health checks are left out so probes don't
 * drown the real traffic. Calls to the backend carry the W3C traceparent header, so a request's
 * spans in the frontend and in the API form one trace.
 *
 * No number plate may reach a trace (#268). Old links and mistyped addresses still arrive with one, so
 * KeepOurPaths replaces every path that is not ours, in everything that a span holds.
 */
import {
  AlwaysOnSampler,
  ParentBasedSampler,
  SamplingDecision,
  type ReadableSpan,
  type Sampler,
  type SamplingResult,
  type Span,
  type SpanProcessor,
} from "@opentelemetry/sdk-trace-base";
import type { Configuration } from "@vercel/otel";

import { ALLOWED_PATHS } from "@/lib/api/allowed";
import { NOT_FOUND_PAGE, PAGES, TWIN_PAGES } from "@/lib/pages";
import { SIGN_IN_PATHS } from "@/lib/signIn/paths";

type Env = Record<string, string | undefined>;

// The liveness check (/health/live) and calls to /api/health/*, which the proxy now answers with 404.
const HEALTH_CHECK = /^\/(api\/)?health\//;

/** Drops health check requests, whatever the caller decided; everything else goes to `next`. */
export class SkipHealthChecks implements Sampler {
  constructor(private readonly next: Sampler) {}

  shouldSample(...args: Parameters<Sampler["shouldSample"]>): SamplingResult {
    const target = args[4]["http.target"];
    if (typeof target === "string" && HEALTH_CHECK.test(target)) {
      return { decision: SamplingDecision.NOT_RECORD };
    }
    return this.next.shouldSample(...args);
  }

  toString(): string {
    return `SkipHealthChecks{${this.next.toString()}}`;
  }
}

// Every path that a trace may show: our pages, the old addresses that redirect, the route patterns that
// Next.js names its work by, and the calls that pages make, at this server and at the API.
const OUR_PATHS = new Set([
  ...PAGES,
  ...TWIN_PAGES,
  NOT_FOUND_PAGE,
  "/compare",
  "/pricing",
  "/quote",
  "/rights",
  "/health/live",
  "/api/page-errors",
  "/api/page-errors/route",
  "/api/[...path]",
  "/api/[...path]/route",
  ...SIGN_IN_PATHS,
  ...SIGN_IN_PATHS.map((path) => `${path}/route`),
  ...ALLOWED_PATHS,
  ...ALLOWED_PATHS.map((path) => path.replace(/^\/api/, "")),
]);

// What stands before the path (a method, a span's name, a scheme and host), then the rest.
const BEFORE_AND_PATH = /^([^/]*?(?:https?:\/\/[^/?#]*)?)(\/.*)$/s;

/** The same text, with a path that is not ours replaced, and without a query. */
export function keepOurPaths(text: string): string {
  const [, before, rest] = BEFORE_AND_PATH.exec(text) ?? [];
  if (before === undefined || rest === undefined) return text;
  const path = rest.replace(/[?#].*$/s, "");
  return before + (OUR_PATHS.has(path) ? path : "/{redacted}");
}

// The attributes that a span may hold, by name. Any other is dropped, so a new one from Next.js or
// @vercel/otel is not sent until somebody has looked at what it holds and added it here.
const ALLOWED_ATTRIBUTES = new Set([
  "error.type",
  "exception.type",
  "http.client.name",
  "http.host",
  "http.method",
  "http.response_content_length_uncompressed",
  "http.response_time",
  "http.route",
  "http.scheme",
  "http.status_code",
  "http.target",
  "http.url",
  "net.peer.name",
  "net.peer.port",
  "next.bubble",
  "next.clientComponentLoadCount",
  "next.page",
  "next.route",
  "next.rsc",
  "next.segment",
  "next.span_category",
  "next.span_name",
  "next.span_type",
  "operation.name",
  "resource.name",
]);

type Values = Record<string, unknown>;

function clean(attributes: Values | undefined) {
  if (!attributes) return;
  const one = (value: unknown) => (typeof value === "string" ? keepOurPaths(value) : value);
  for (const [key, value] of Object.entries(attributes)) {
    if (!ALLOWED_ATTRIBUTES.has(key)) delete attributes[key];
    else attributes[key] = Array.isArray(value) ? value.map(one) : one(value);
  }
  // The address that was asked for. Anything but a path, such as a full address, is not ours.
  const target = attributes["http.target"];
  if (typeof target === "string" && !target.startsWith("/")) {
    attributes["http.target"] = "/{redacted}";
  }
}

function cleanSpan(span: ReadableSpan) {
  // The fields are read-only in the type, and this is the one place that rewrites them.
  (span as { name: string }).name = keepOurPaths(span.name);
  clean(span.attributes);
  delete span.status.message;
  for (const event of span.events) clean(event.attributes);
  for (const link of span.links) clean(link.attributes);
}

/**
 * Changes each span as it ends, before the exporter after it takes it. An error's own text is not sent,
 * because it can hold an address: its type and the span's name say enough, as in the API.
 */
export class KeepOurPaths implements SpanProcessor {
  onStart(span: Span): void {
    // A caller's `tracestate` is free text that would be sent on to the API and to the collector.
    span.spanContext().traceState = undefined;
  }

  onEnd(span: ReadableSpan): void {
    try {
      cleanSpan(span);
    } catch {
      // An error here would break the request. Send the span's times and ids, and nothing else.
      Object.assign(span, {
        name: "",
        attributes: {},
        status: { code: span.status.code },
        events: [],
        links: [],
      });
    }
  }

  async forceFlush(): Promise<void> {}

  async shutdown(): Promise<void> {}
}

export function telemetryConfig(env: Env): Configuration {
  const backend = env.API_BASE_URL?.replace(/\/*$/, "/");
  return {
    serviceName: env.OTEL_SERVICE_NAME || "web",
    // Every trace is kept, as the backend keeps them, and a span whose caller sampled follows its
    // caller; to keep a fraction, use a TraceIdRatioBasedSampler as the root. The health check
    // filter goes outside: a parent-based sampler never asks its root when the caller (a probe
    // from an instrumented load balancer, say) sent a sampled traceparent.
    traceSampler: new SkipHealthChecks(new ParentBasedSampler({ root: new AlwaysOnSampler() })),
    // In this order: the first changes a span, and "auto" is @vercel/otel's own exporter.
    spanProcessors: [new KeepOurPaths(), "auto"],
    // Without "baggage", which would pass a caller's free text on to the API.
    propagators: ["tracecontext"],
    // traceparent goes to the backend only, never to other hosts the server fetches from.
    instrumentationConfig: { fetch: { propagateContextUrls: backend ? [backend] : [] } },
  };
}
