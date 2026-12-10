import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { createAccessToken, verifyAccessToken } from "./access-token.js";

const signingKey = new TextEncoder().encode(env.ACCESS_TOKEN_SECRET);

async function createToken(
  claims: { issuer?: string; audience?: string; expiresAt?: number } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(claims.issuer ?? env.AUTH_TOKEN_ISSUER)
    .setAudience(claims.audience ?? env.AUTH_TOKEN_AUDIENCE)
    .setSubject(randomUUID())
    .setIssuedAt(now)
    .setExpirationTime(claims.expiresAt ?? now + env.ACCESS_TOKEN_TTL_SECONDS)
    .sign(signingKey);
}

describe("access tokens", () => {
  it("issues and verifies a short-lived token with required identity claims", async () => {
    const userId = randomUUID();
    const token = await createAccessToken(userId);
    const claims = await verifyAccessToken(token);

    expect(claims.userId).toBe(userId);
    expect(claims.expiresAt - claims.issuedAt).toBe(env.ACCESS_TOKEN_TTL_SECONDS);
  });

  it("rejects malformed, expired, incorrectly signed, wrong-issuer and wrong-audience tokens", async () => {
    const wrongSignature = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(randomUUID())
      .setIssuer(env.AUTH_TOKEN_ISSUER)
      .setAudience(env.AUTH_TOKEN_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode("a different signing key with enough entropy"));
    const invalidTokens = [
      "not-a-jwt",
      await createToken({ expiresAt: Math.floor(Date.now() / 1000) - 1 }),
      await createToken({ issuer: "https://invalid.example" }),
      await createToken({ audience: "another-client" }),
      wrongSignature,
    ];

    for (const token of invalidTokens) {
      await expect(verifyAccessToken(token)).rejects.toThrow();
    }
  });
});
