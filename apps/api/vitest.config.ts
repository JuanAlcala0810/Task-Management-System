import { defineConfig } from "vitest/config";

process.env.NODE_ENV = "test";
process.env.ACCESS_TOKEN_SECRET ??=
  "unit-test-only-access-token-secret-with-at-least-32-bytes";
process.env.CSRF_SECRET ??= "unit-test-only-csrf-signing-secret-with-at-least-32-bytes";

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    "postgresql://task_app:task_app_dev_password@127.0.0.1:5432/task_management";
}

if (!process.env.TEST_DATABASE_URL) {
  process.env.TEST_DATABASE_URL =
    "postgresql://task_app:task_app_dev_password@127.0.0.1:5432/task_management_test";
}

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    exclude: ["src/**/*.integration.test.ts"],
  },
});
