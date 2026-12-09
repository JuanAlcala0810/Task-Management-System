import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { defineConfig, env as prismaEnv } from "prisma/config";

const rootEnvPath = fileURLToPath(new URL("../../.env", import.meta.url));

if (existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: prismaEnv("DATABASE_URL"),
  },
});
