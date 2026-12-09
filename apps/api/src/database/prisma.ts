import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

function getConnectionString(): string {
  if (env.NODE_ENV === "test") {
    if (!env.TEST_DATABASE_URL) {
      throw new Error("TEST_DATABASE_URL is required when NODE_ENV is test.");
    }

    return env.TEST_DATABASE_URL;
  }

  return env.DATABASE_URL;
}

const globalForPrisma = globalThis as typeof globalThis & {
  prismaClient?: PrismaClient;
};

const adapter = new PrismaPg({
  connectionString: getConnectionString(),
  connectionTimeoutMillis: 3000,
});

export const prisma = globalForPrisma.prismaClient ?? new PrismaClient({ adapter });

if (env.NODE_ENV !== "production") {
  globalForPrisma.prismaClient = prisma;
}

export async function checkDatabaseConnection(): Promise<void> {
  await prisma.$queryRaw`SELECT 1`;
}
