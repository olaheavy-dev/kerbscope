// OpenTelemetry for the server (https://nextjs.org/docs/app/guides/open-telemetry), set up through
// @vercel/otel: Next.js's own spans for every request, and a span for each fetch. As in the backend,
// nothing is set up, or even loaded, until an OTLP endpoint is configured; src/lib/telemetry.ts
// has the settings.

import type { Instrumentation } from "next";

type Env = Record<string, string | undefined>;

export function exportConfigured(env: Env): boolean {
  return Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT || env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT);
}

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // First, so every setting below and in each request can come from a file. Imported here, because only the
  // Node.js server has a file system.
  const { loadSecrets } = await import("@/lib/secrets");
  loadSecrets(process.env);
  const { checkSignInSettings } = await import("@/lib/signIn/settings");
  checkSignInSettings(process.env);
  // Before the first call, and after the secrets, so a fault in those is printed whole. `next dev` hides nothing.
  if (process.env.NODE_ENV === "production") {
    const { guardConsole } = await import("@/lib/console-lines");
    guardConsole();
  }
  if (!exportConfigured(process.env)) return;
  const [{ registerOTel }, { telemetryConfig }] = await Promise.all([
    import("@vercel/otel"),
    import("@/lib/telemetry"),
  ]);
  registerOTel(telemetryConfig(process.env));
}

/**
 * An error on the server makes one line in our log (#266): the route and Next.js's number for the error, which the
 * error page shows too. Never the address, or the error's words. The visitor's address
 * only becomes the code that the limit counts (src/lib/api/visitor.ts).
 */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  { headers },
  { routePath },
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { recordServerError } = await import("@/lib/errors/server");
  recordServerError(error, routePath, headers["x-forwarded-for"]);
};
