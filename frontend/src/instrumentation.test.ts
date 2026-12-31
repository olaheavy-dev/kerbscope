// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exportConfigured, register } from "./instrumentation";

const registerOTel = vi.hoisted(() => vi.fn());
vi.mock("@vercel/otel", () => ({ registerOTel }));

describe("instrumentation", () => {
  it("sets up telemetry only when an OTLP endpoint is configured", () => {
    expect(exportConfigured({})).toBe(false);
    expect(exportConfigured({ OTEL_EXPORTER_OTLP_ENDPOINT: "" })).toBe(false);
    expect(exportConfigured({ OTEL_EXPORTER_OTLP_ENDPOINT: "http://collector:4318" })).toBe(true);
    expect(
      exportConfigured({ OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: "http://collector:4318/v1/traces" }),
    ).toBe(true);
  });

  it("reads the secret files before it looks at any setting", async () => {
    const folder = mkdtempSync(join(tmpdir(), "kerbscope-secrets-"));
    writeFileSync(join(folder, "OTEL_EXPORTER_OTLP_ENDPOINT"), "http://collector.test:4318\n");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SECRETS_DIRECTORY", folder);
    vi.stubEnv("OTEL_EXPORTER_OTLP_ENDPOINT", "");

    try {
      await register();

      expect(process.env.OTEL_EXPORTER_OTLP_ENDPOINT).toBe("http://collector.test:4318");
      expect(registerOTel).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllEnvs();
      rmSync(folder, { recursive: true });
    }
  });

  it("stops the start when sign-in is on without its settings", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SIGN_IN", "on");
    await expect(register()).rejects.toThrow(/SITE_ORIGIN, NEON_AUTH_BASE_URL/);
    vi.unstubAllEnvs();
  });
});
