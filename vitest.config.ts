import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// import.meta.dirname, not __dirname: package.json sets "type": "module", so this file is ESM
// and __dirname only exists because Vite currently loads the config by bundling it to CJS.
// Vite's native config loader is planned to become the default, and warns on every run that it
// does not support this. Then the alias would resolve to undefined and every "@/..." import in
// the test suite would stop resolving.
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/components/**"],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
