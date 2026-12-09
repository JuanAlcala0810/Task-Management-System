import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const envFilePath = fileURLToPath(new URL("../../../../.env", import.meta.url));

if (existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath });
}

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
    DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol),
        "Must be a PostgreSQL connection URL.",
      ),
    TEST_DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) => ["postgres:", "postgresql:"].includes(new URL(value).protocol),
        "Must be a PostgreSQL connection URL.",
      )
      .optional(),
  })
  .superRefine((configuration, context) => {
    if (configuration.NODE_ENV === "test" && !configuration.TEST_DATABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["TEST_DATABASE_URL"],
        message: "Required when NODE_ENV is test.",
      });
    }

    if (
      configuration.TEST_DATABASE_URL &&
      configuration.DATABASE_URL === configuration.TEST_DATABASE_URL
    ) {
      context.addIssue({
        code: "custom",
        path: ["TEST_DATABASE_URL"],
        message: "Must not point to the development database.",
      });
    }
  });

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  const issues = parsedEnvironment.error.issues
    .map((issue) => `${issue.path.join(".") || "environment"}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid API environment configuration: ${issues}`);
}

export const env = parsedEnvironment.data;
