import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const envFilePath = fileURLToPath(new URL("../../../../.env", import.meta.url));

if (existsSync(envFilePath)) {
  dotenv.config({ path: envFilePath });
}

const signingSecretSchema = z
  .string()
  .min(32, "Must contain at least 32 characters.")
  .refine(
    (value) => !value.toLowerCase().startsWith("replace_with_"),
    "Must be replaced with a generated secret.",
  )
  .refine(
    (value) => new Set(value).size >= 10,
    "Must contain sufficient character diversity.",
  );

export const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    WEB_ORIGIN: z
      .string()
      .url()
      .default("http://localhost:5173")
      .refine((value) => {
        if (!URL.canParse(value)) {
          return false;
        }

        const origin = new URL(value);
        return ["http:", "https:"].includes(origin.protocol) && origin.origin === value;
      }, "Must be an HTTP(S) origin without a path."),
    DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) =>
          URL.canParse(value) &&
          ["postgres:", "postgresql:"].includes(new URL(value).protocol),
        "Must be a PostgreSQL connection URL.",
      ),
    TEST_DATABASE_URL: z
      .string()
      .url()
      .refine(
        (value) =>
          URL.canParse(value) &&
          ["postgres:", "postgresql:"].includes(new URL(value).protocol),
        "Must be a PostgreSQL connection URL.",
      )
      .optional(),
    ACCESS_TOKEN_SECRET: signingSecretSchema,
    CSRF_SECRET: signingSecretSchema,
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .min(300)
      .max(60 * 60 * 24 * 90)
      .default(60 * 60 * 24 * 7),
    AUTH_TOKEN_ISSUER: z.string().min(1).default("task-management-api"),
    AUTH_TOKEN_AUDIENCE: z.string().min(1).default("task-management-web"),
    AUTH_RATE_LIMIT_WINDOW_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(24 * 60 * 60 * 1000)
      .default(15 * 60 * 1000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).max(1000).default(10),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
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

    if (
      configuration.NODE_ENV === "production" &&
      URL.canParse(configuration.WEB_ORIGIN) &&
      new URL(configuration.WEB_ORIGIN).protocol !== "https:"
    ) {
      context.addIssue({
        code: "custom",
        path: ["WEB_ORIGIN"],
        message: "Must use HTTPS in production.",
      });
    }

    if (configuration.NODE_ENV === "production") {
      for (const name of ["ACCESS_TOKEN_SECRET", "CSRF_SECRET"] as const) {
        const secret = configuration[name];
        if (secret.length < 43 || !/^[A-Za-z0-9_-]+$/.test(secret)) {
          context.addIssue({
            code: "custom",
            path: [name],
            message: "Production secrets must be at least 32-byte base64url values.",
          });
        }
      }
    }

    if (configuration.ACCESS_TOKEN_SECRET === configuration.CSRF_SECRET) {
      context.addIssue({
        code: "custom",
        path: ["CSRF_SECRET"],
        message: "Must differ from ACCESS_TOKEN_SECRET.",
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
