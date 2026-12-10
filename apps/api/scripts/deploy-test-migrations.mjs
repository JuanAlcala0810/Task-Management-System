import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const apiDirectory = fileURLToPath(new URL("../", import.meta.url));
const prismaCliPath = fileURLToPath(
  new URL("../../../node_modules/prisma/build/index.js", import.meta.url),
);
dotenv.config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)) });

function parseDatabaseUrl(value, variableName) {
  if (!value) {
    throw new Error(`${variableName} must be set before end-to-end tests run.`);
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

  if (!localHosts.has(test.url.hostname) || !test.databaseName.endsWith("_test")) {
    throw new Error(
      "End-to-end tests require a local database whose name ends in _test.",
    );
  }
  if (
    development.databaseName.endsWith("_test") ||
    developmentIdentity === testIdentity
  ) {
    throw new Error("The test database must be separate from the development database.");
  }

  const result = spawnSync(
    process.execPath,
    [prismaCliPath, "migrate", "deploy", "--config", "prisma.config.ts"],
    {
      cwd: apiDirectory,
      env: { ...process.env, DATABASE_URL: test.url.href },
      stdio: "inherit",
    },
  );

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      "Prisma migrations could not be deployed to the isolated test database.",
    );
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "End-to-end database preparation failed.",
  );
  process.exitCode = 1;
}
