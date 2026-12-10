import { defineConfig } from "vitest/config";

process.env.NODE_ENV = "test";
process.env.ACCESS_TOKEN_SECRET ??=
  "integration-test-only-access-token-secret-at-least-32-bytes";
process.env.CSRF_SECRET ??= "integration-test-only-csrf-signing-secret-at-least-32-bytes";
process.env.AUTH_RATE_LIMIT_MAX ??= "100";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.integration.test.ts"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
});
