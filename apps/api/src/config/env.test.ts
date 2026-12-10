import { describe, expect, it } from "vitest";
import { environmentSchema } from "./env.js";

const accessSecret = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const csrfSecret = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

describe("environment secret validation", () => {
  it("keeps the normal authentication rate limit at ten attempts per window", () => {
    const result = environmentSchema.parse({
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: accessSecret,
      CSRF_SECRET: csrfSecret,
    });

    expect(result.AUTH_RATE_LIMIT_MAX).toBe(10);
    expect(result.AUTH_RATE_LIMIT_WINDOW_MS).toBe(15 * 60 * 1000);
  });

  it("accepts distinct generated-format signing secrets in production", () => {
    const result = environmentSchema.safeParse({
      NODE_ENV: "production",
      WEB_ORIGIN: "https://app.example",
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: accessSecret,
      CSRF_SECRET: csrfSecret,
    });

    expect(result.success).toBe(true);
  });

  it("rejects placeholder and low-diversity signing secrets", () => {
    const placeholder = environmentSchema.safeParse({
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: "replace_with_a_generated_random_32_byte_or_longer_secret",
      CSRF_SECRET: csrfSecret,
    });
    const lowDiversity = environmentSchema.safeParse({
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: "a".repeat(64),
      CSRF_SECRET: csrfSecret,
    });

    expect(placeholder.success).toBe(false);
    expect(lowDiversity.success).toBe(false);
  });

  it("rejects short or non-base64url secrets in production", () => {
    const shortSecret = environmentSchema.safeParse({
      NODE_ENV: "production",
      WEB_ORIGIN: "https://app.example",
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: "short-but-diverse-secret-value-123456",
      CSRF_SECRET: csrfSecret,
    });
    const invalidFormat = environmentSchema.safeParse({
      NODE_ENV: "production",
      WEB_ORIGIN: "https://app.example",
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: `${accessSecret}=`,
      CSRF_SECRET: csrfSecret,
    });

    expect(shortSecret.success).toBe(false);
    expect(invalidFormat.success).toBe(false);
  });

  it("requires a precise HTTPS origin in production", () => {
    const invalidOrigins = ["*", "https://app.example/path", "http://app.example"];
    const results = invalidOrigins.map((WEB_ORIGIN) =>
      environmentSchema.safeParse({
        NODE_ENV: "production",
        WEB_ORIGIN,
        DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
        ACCESS_TOKEN_SECRET: accessSecret,
        CSRF_SECRET: csrfSecret,
      }),
    );

    expect(results.every((result) => !result.success)).toBe(true);
  });

  it("accepts only bounded integer proxy-hop counts", () => {
    const baseEnvironment = {
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: accessSecret,
      CSRF_SECRET: csrfSecret,
    };

    expect(
      environmentSchema.parse({ ...baseEnvironment, TRUST_PROXY_HOPS: 2 }),
    ).toMatchObject({ TRUST_PROXY_HOPS: 2 });
    expect(
      [-1, 1.5, 6].map((TRUST_PROXY_HOPS) =>
        environmentSchema.safeParse({ ...baseEnvironment, TRUST_PROXY_HOPS }),
      ),
    ).toEqual([
      expect.objectContaining({ success: false }),
      expect.objectContaining({ success: false }),
      expect.objectContaining({ success: false }),
    ]);
  });

  it("uses a host-provided PORT before the local API_PORT fallback", () => {
    const baseEnvironment = {
      DATABASE_URL: "postgresql://task_app:password@localhost:5432/task_management",
      ACCESS_TOKEN_SECRET: accessSecret,
      CSRF_SECRET: csrfSecret,
    };

    const localConfiguration = environmentSchema.parse({
      ...baseEnvironment,
      API_PORT: 3001,
    });
    expect(localConfiguration.API_PORT).toBe(3001);
    expect(localConfiguration.PORT).toBeUndefined();
    expect(
      environmentSchema.parse({ ...baseEnvironment, PORT: 8080, API_PORT: 3001 }),
    ).toMatchObject({ PORT: 8080, API_PORT: 3001 });
  });
});
