const REFERENCE = /^[0-9a-f]{32}$/;

/** The reference in an error from the API, which also stands in its log (backend UnexpectedErrors.cs). */
export function referenceOf(problem: unknown): string | undefined {
  if (!problem || typeof problem !== "object" || !("traceId" in problem)) return;
  const { traceId } = problem;
  return typeof traceId === "string" && REFERENCE.test(traceId) ? traceId : undefined;
}
