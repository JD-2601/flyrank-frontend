import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    testTimeout: 20000,
    // Playwright tests live in e2e/ and run with `npm run test:e2e`, not Vitest.
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
