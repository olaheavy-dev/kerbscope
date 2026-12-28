import type { Reporter, TestError } from "@playwright/test/reporter";
import { portHint } from "./browser-ports";

// Busy ports fail before global setup. Playwright's default advice is to reuse the server,
// which can save screenshots of a different site. Point to the safe setting instead.
export default class PortReporter implements Reporter {
  // Playwright 1.66 defers older reporters until after the built-in reporters print startup errors.
  version() {
    return "v2";
  }

  onError(error: TestError) {
    const port = /localhost:(\d+) is already used/.exec(error.message ?? "")?.[1];
    if (!port || !error.message) return;
    const hint = portHint(Number(port), "is busy");
    error.stack = error.stack?.replace(error.message, hint);
    error.message = hint;
  }
}
