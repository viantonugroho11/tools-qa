import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      exclude: ["src/server.ts"],
      reporter: ["text-summary", "lcov", "json-summary"],
      // Floor, not target: CI fails if coverage regresses below what unit+integration reach today.
      thresholds: { statements: 65, branches: 55, functions: 65, lines: 68 },
    },
  },
});
