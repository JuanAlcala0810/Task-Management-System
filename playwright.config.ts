import dotenv from "dotenv";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

dotenv.config({ path: resolve(process.cwd(), ".env") });

const inheritedEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  ),
);
const testEnvironment: Record<string, string> = {
  ...inheritedEnvironment,
  NODE_ENV: "test",
  WEB_ORIGIN: "http://localhost:5173",
  ACCESS_TOKEN_SECRET:
    process.env.ACCESS_TOKEN_SECRET ??
    "e2e-only-access-token-secret-never-use-in-production",
  CSRF_SECRET:
    process.env.CSRF_SECRET ?? "e2e-only-csrf-token-secret-never-use-in-production",
  AUTH_RATE_LIMIT_MAX: "100",
};

export default defineConfig({
  testDir: "./apps/web/e2e",
  globalSetup: "./apps/web/e2e/global-setup.ts",
  globalTeardown: "./apps/web/e2e/global-teardown.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  ...(process.env.CI ? { workers: 1 } : {}),
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: "npm run dev --workspace=@task-management/api",
      url: "http://127.0.0.1:3001/api/v1/health/ready",
      reuseExistingServer: false,
      timeout: 120_000,
      env: testEnvironment,
    },
    {
      command: "npm run dev --workspace=@task-management/web -- --host 127.0.0.1",
      url: "http://localhost:5173",
      reuseExistingServer: false,
      timeout: 120_000,
      env: inheritedEnvironment,
    },
  ],
});
