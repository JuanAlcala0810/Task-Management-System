import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { env } from "../../config/env.js";

const signingKey = new TextEncoder().encode(env.ACCESS_TOKEN_SECRET);
const subjectSchema = z.string().uuid();

export interface AccessTokenClaims {
  userId: string;
  issuedAt: number;
  expiresAt: number;
}

export async function createAccessToken(userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(env.AUTH_TOKEN_ISSUER)
    .setAudience(env.AUTH_TOKEN_AUDIENCE)
    .setSubject(userId)
    .setIssuedAt(now)
    .setExpirationTime(now + env.ACCESS_TOKEN_TTL_SECONDS)
    .sign(signingKey);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, signingKey, {
    algorithms: ["HS256"],
    issuer: env.AUTH_TOKEN_ISSUER,
    audience: env.AUTH_TOKEN_AUDIENCE,
    maxTokenAge: env.ACCESS_TOKEN_TTL_SECONDS,
    requiredClaims: ["sub", "iat", "exp", "iss", "aud"],
  });
  const userId = subjectSchema.parse(payload.sub);

  if (typeof payload.iat !== "number" || typeof payload.exp !== "number") {
    throw new Error("Access token is missing required time claims.");
  }

  return { userId, issuedAt: payload.iat, expiresAt: payload.exp };
}
