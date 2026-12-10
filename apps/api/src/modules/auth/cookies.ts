import type { CookieOptions, Response } from "express";
import { env } from "../../config/env.js";

export const refreshCookieName = "refresh_token";
export const csrfCookieName = "csrf_token";
export const csrfHeaderName = "x-csrf-token";
export const authCookiePath = "/api/v1/auth";

function baseCookieOptions(environment = env.NODE_ENV): CookieOptions {
  return {
    secure: environment === "production",
    sameSite: "lax",
    path: authCookiePath,
  };
}

export function getRefreshCookieOptions(environment = env.NODE_ENV): CookieOptions {
  return {
    ...baseCookieOptions(environment),
    httpOnly: true,
  };
}

export function getCsrfCookieOptions(environment = env.NODE_ENV): CookieOptions {
  return {
    ...baseCookieOptions(environment),
    httpOnly: false,
  };
}

export function setRefreshCookie(
  response: Response,
  token: string,
  expiresAt: Date,
): void {
  response.cookie(refreshCookieName, token, {
    ...getRefreshCookieOptions(),
    expires: expiresAt,
  });
}

export function clearRefreshCookie(response: Response): void {
  response.clearCookie(refreshCookieName, getRefreshCookieOptions());
}

export function clearCsrfCookie(response: Response): void {
  response.clearCookie(csrfCookieName, getCsrfCookieOptions());
}

export function setCsrfCookie(response: Response, token: string, expiresAt: Date): void {
  response.cookie(csrfCookieName, token, {
    ...getCsrfCookieOptions(),
    expires: expiresAt,
  });
}
