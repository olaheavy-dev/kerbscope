import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";

/** Next.js gives an imported picture an address and a size, and Vite gives only the address. */
const pictures: Plugin = {
  name: "pictures-as-in-nextjs",
  enforce: "pre",
  load(id) {
    if (!id.endsWith(".webp")) return null;
    const src = id.slice(id.indexOf("/src/"));
    return `export default ${JSON.stringify({ src, width: 960, height: 540 })}`;
  },
};

export default defineConfig({
  plugins: [react(), pictures],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Node cannot find "next/headers" from inside this package, and Vite can. It also lets a test replace it.
    server: { deps: { inline: [/@neon\/auth/] } },
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "*.test.ts"],
  },
});
