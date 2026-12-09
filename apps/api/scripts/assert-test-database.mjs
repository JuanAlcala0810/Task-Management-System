import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const rootEnvPath = fileURLToPath(new URL("../../../.env", import.meta.url));

if (existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

function parseDatabaseUrl(value, variableName) {
  if (!value) {
    throw new Error(`${variableName} must be set before integration tests run.`);
  }

  let url;

  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL connection URL.`);
  }

  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error(`${variableName} must use the PostgreSQL URL scheme.`);
  }

  return {
    url,
    databaseName: decodeURIComponent(url.pathname.slice(1)),
  };
}

try {
  const development = parseDatabaseUrl(process.env.DATABASE_URL, "DATABASE_URL");
  const test = parseDatabaseUrl(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  const localHosts = new Set(["localhost", "127.0.0.1", "::1"]);
  const developmentIdentity = `${development.url.host}${development.url.pathname}`;
  const testIdentity = `${test.url.host}${test.url.pathname}`;

  if (!localHosts.has(test.url.hostname)) {
    throw new Error("TEST_DATABASE_URL must point to a local PostgreSQL host.");
  }

  if (!test.databaseName.endsWith("_test")) {
    throw new Error("The test database name must end with _test.");
  }

  if (development.databaseName.endsWith("_test")) {
    throw new Error("DATABASE_URL must not point to a test database.");
  }

  if (developmentIdentity === testIdentity) {
    throw new Error("The integration database must differ from DATABASE_URL.");
  }

  console.info(`Integration database safety checks passed for ${test.databaseName}.`);
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message
      : "Invalid integration database configuration.",
  );
  process.exitCode = 1;
}
