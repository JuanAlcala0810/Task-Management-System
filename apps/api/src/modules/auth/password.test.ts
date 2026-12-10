import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, argon2idOptions } from "./password.js";

describe("Argon2id password hashing", () => {
  it("uses the configured Argon2id cost and never verifies a different password", async () => {
    const password = "a long passphrase for local tests";
    const hash = await hashPassword(password);

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(argon2idOptions).toMatchObject({
      memoryCost: 19_456,
      timeCost: 2,
      parallelism: 1,
    });
    await expect(verifyPassword(hash, password)).resolves.toBe(true);
    await expect(verifyPassword(hash, "incorrect passphrase")).resolves.toBe(false);
    expect(hash).not.toContain(password);
  });
});
