import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";
import { ApiError } from "../../middleware/error-handler.js";
import { hashRefreshToken } from "./refresh-token.js";

const csrfSecret = new TextEncoder().encode(env.CSRF_SECRET);
export const csrfTokenLifetimeSeconds = 60 * 60 * 2;

function sign(payload: string): string {
  return createHmac("sha256", csrfSecret).update(payload).digest("base64url");
}

function constantTimeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function createCsrfToken(
  refreshToken?: string,
  now = Math.floor(Date.now() / 1000),
): string {
  const nonce = randomBytes(32).toString("base64url");
  const expiresAt = now + csrfTokenLifetimeSeconds;
  const sessionBinding = refreshToken ? hashRefreshToken(refreshToken) : "preauth";
  const payload = `${nonce}.${expiresAt}.${sessionBinding}`;
  return `${payload}.${sign(payload)}`;
}

export function isValidCsrfToken(token: string, refreshToken?: string): boolean {
  const [nonce, expiration, sessionBinding, signature, ...rest] = token.split(".");
  if (!nonce || !expiration || !sessionBinding || !signature || rest.length > 0) {
    return false;
  }

  const expiresAt = Number(expiration);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expectedBinding = refreshToken ? hashRefreshToken(refreshToken) : "preauth";
  if (sessionBinding !== expectedBinding) {
    return false;
  }

  const payload = `${nonce}.${expiration}.${sessionBinding}`;
  return constantTimeEqual(signature, sign(payload));
}

export function assertTrustedOrigin(origin: string | undefined): void {
  if (origin !== env.WEB_ORIGIN) {
    throw new ApiError(403, "CSRF_REJECTED", "Request origin is not allowed.");
  }
}

export function assertCsrfRequest(
  origin: string | undefined,
  cookieToken: string | undefined,
  headerToken: string | undefined,
  refreshToken?: string,
): void {
  assertTrustedOrigin(origin);

  if (
    !cookieToken ||
    !headerToken ||
    !constantTimeEqual(cookieToken, headerToken) ||
    !isValidCsrfToken(cookieToken, refreshToken)
  ) {
    throw new ApiError(403, "CSRF_REJECTED", "CSRF token is missing or invalid.");
  }
}
