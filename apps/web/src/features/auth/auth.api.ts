import {
  authenticationResponseSchema,
  csrfResponseSchema,
  loginRequestSchema,
  logoutResponseSchema,
  publicUserResponseSchema,
  refreshResponseSchema,
  registerRequestSchema,
  type LoginRequest,
  type RegisterRequest,
} from "@task-management/contracts/auth";
import { requestApi } from "../../lib/api/transport.js";

export async function fetchCsrfToken(signal?: AbortSignal) {
  return requestApi("/auth/csrf", csrfResponseSchema, {
    credentials: "include",
    ...(signal ? { signal } : {}),
  });
}

export async function registerWithPassword(
  credentials: RegisterRequest,
  signal?: AbortSignal,
) {
  const request = registerRequestSchema.parse(credentials);
  const csrf = await fetchCsrfToken(signal);

  return requestApi("/auth/register", authenticationResponseSchema, {
    method: "POST",
    body: request,
    credentials: "include",
    headers: { "X-CSRF-Token": csrf.csrfToken },
    ...(signal ? { signal } : {}),
  });
}

export async function loginWithPassword(credentials: LoginRequest, signal?: AbortSignal) {
  const request = loginRequestSchema.parse(credentials);
  const csrf = await fetchCsrfToken(signal);

  return requestApi("/auth/login", authenticationResponseSchema, {
    method: "POST",
    body: request,
    credentials: "include",
    headers: { "X-CSRF-Token": csrf.csrfToken },
    ...(signal ? { signal } : {}),
  });
}

export async function refreshAuthentication(signal?: AbortSignal) {
  const csrf = await fetchCsrfToken(signal);

  return requestApi("/auth/refresh", refreshResponseSchema, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrf.csrfToken },
    ...(signal ? { signal } : {}),
  });
}

export async function logoutFromServer(signal?: AbortSignal) {
  const csrf = await fetchCsrfToken(signal);

  return requestApi("/auth/logout", logoutResponseSchema, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrf.csrfToken },
    ...(signal ? { signal } : {}),
  });
}

export function fetchAuthenticatedUser(accessToken: string, signal?: AbortSignal) {
  return requestApi("/auth/me", publicUserResponseSchema, {
    accessToken,
    ...(signal ? { signal } : {}),
  });
}
