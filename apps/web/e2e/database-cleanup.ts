import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";

function getTestDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!databaseUrl || !testDatabaseUrl) {
    throw new Error("E2E requires DATABASE_URL and TEST_DATABASE_URL.");
  }

  const development = new URL(databaseUrl);
  const test = new URL(testDatabaseUrl);
  const developmentName = decodeURIComponent(development.pathname.slice(1));
  const testName = decodeURIComponent(test.pathname.slice(1));
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  if (
    !localHosts.has(test.hostname) ||
    !testName.endsWith("_test") ||
    developmentName.endsWith("_test") ||
    test.host + test.pathname === development.host + development.pathname
  ) {
    throw new Error("E2E refuses to use a non-local or non-isolated test database.");
  }
  return testDatabaseUrl;
}

async function removeSyntheticAccounts(): Promise<void> {
  const pool = new Pool({ connectionString: getTestDatabaseUrl() });
  try {
    await pool.query('DELETE FROM "User" WHERE "email" LIKE $1', [
      "m5-e2e-%@taskflow.test",
    ]);
  } finally {
    await pool.end();
  }
}

export async function cleanSyntheticAccounts(): Promise<void> {
  await removeSyntheticAccounts();
}

export async function prepareArtifactDirectory(): Promise<void> {
  await mkdir(resolve(process.cwd(), ".artifacts", "milestone5"), {
    recursive: true,
  });
}
