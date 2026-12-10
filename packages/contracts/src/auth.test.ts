import { describe, expect, it } from "vitest";
import { loginRequestSchema, registerRequestSchema } from "./auth.js";

describe("authentication request password limits", () => {
  const email = "security-test@example.test";

  it("enforces registration length bounds before password hashing", () => {
    expect(
      registerRequestSchema.safeParse({ email, password: "a".repeat(12) }).success,
    ).toBe(true);
    expect(
      registerRequestSchema.safeParse({ email, password: "a".repeat(11) }).success,
    ).toBe(false);
    expect(
      registerRequestSchema.safeParse({ email, password: "a".repeat(129) }).success,
    ).toBe(false);
  });

  it("caps login password input before verification", () => {
    expect(loginRequestSchema.safeParse({ email, password: "x" }).success).toBe(true);
    expect(
      loginRequestSchema.safeParse({ email, password: "a".repeat(129) }).success,
    ).toBe(false);
  });
});
