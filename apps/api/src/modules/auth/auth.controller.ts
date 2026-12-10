import type { RequestHandler, Response } from "express";
import {
  authenticationResponseSchema,
  csrfResponseSchema,
  loginRequestSchema,
  publicUserResponseSchema,
  refreshResponseSchema,
  registerRequestSchema,
} from "@task-management/contracts";
import { env } from "../../config/env.js";
import { ApiError } from "../../middleware/error-handler.js";
import {
  refreshCookieName,
  clearCsrfCookie,
  setCsrfCookie,
  setRefreshCookie,
  clearRefreshCookie,
} from "./cookies.js";
import {
  createCsrfToken as generateCsrfToken,
  csrfTokenLifetimeSeconds,
} from "./csrf.js";
import {
  getPublicUser,
  login,
  register,
  revokeRefreshSession,
  rotateRefreshToken,
} from "./auth.service.js";
import type { AuthenticatedLocals } from "./auth.middleware.js";

function setAuthenticationResponse(
  response: Response,
  session: Awaited<ReturnType<typeof register>>,
  statusCode: number,
): void {
  setRefreshCookie(response, session.refreshToken, session.refreshExpiresAt);
  const csrfToken = createSessionCsrfToken(response, session.refreshToken);
  response.status(statusCode).json(
    authenticationResponseSchema.parse({
      user: {
        ...session.user,
        createdAt: session.user.createdAt.toISOString(),
      },
      accessToken: session.accessToken,
      tokenType: "Bearer",
      expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
      csrfToken,
    }),
  );
}

function createSessionCsrfToken(response: Response, refreshToken?: string): string {
  const token = generateCsrfToken(refreshToken);
  setCsrfCookie(response, token, new Date(Date.now() + csrfTokenLifetimeSeconds * 1000));
  return token;
}

export const createCsrfToken: RequestHandler = (request, response) => {
  const token = createSessionCsrfToken(
    response,
    request.cookies?.[refreshCookieName] as string | undefined,
  );
  response.status(200).json(csrfResponseSchema.parse({ csrfToken: token }));
};

export const registerUser: RequestHandler = async (request, response) => {
  const parsed = registerRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new ApiError(400, "INVALID_REQUEST", "Registration details are invalid.");
  }

  const session = await register(parsed.data.email, parsed.data.password);
  setAuthenticationResponse(response, session, 201);
};

export const loginUser: RequestHandler = async (request, response) => {
  const parsed = loginRequestSchema.safeParse(request.body);
  if (!parsed.success) {
    throw new ApiError(400, "INVALID_REQUEST", "Login details are invalid.");
  }

  const session = await login(parsed.data.email, parsed.data.password);
  setAuthenticationResponse(response, session, 200);
};

export const refreshSession: RequestHandler = async (request, response) => {
  const token = request.cookies?.[refreshCookieName] as string | undefined;
  if (!token) {
    throw new ApiError(
      401,
      "INVALID_REFRESH_TOKEN",
      "The refresh session is invalid or expired.",
    );
  }

  const session = await rotateRefreshToken(token);
  setRefreshCookie(response, session.refreshToken, session.refreshExpiresAt);
  const csrfToken = createSessionCsrfToken(response, session.refreshToken);
  response.status(200).json(
    refreshResponseSchema.parse({
      accessToken: session.accessToken,
      tokenType: "Bearer",
      expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
      csrfToken,
    }),
  );
};

export const logoutUser: RequestHandler = async (request, response) => {
  const token = request.cookies?.[refreshCookieName] as string | undefined;
  await revokeRefreshSession(token);
  clearRefreshCookie(response);
  clearCsrfCookie(response);
  response.status(204).end();
};

export const getCurrentUser: RequestHandler<
  Record<string, never>,
  unknown,
  unknown,
  unknown,
  AuthenticatedLocals
> = async (_request, response) => {
  const user = await getPublicUser(response.locals.userId);
  if (!user) {
    throw new ApiError(401, "UNAUTHENTICATED", "Authentication is required.");
  }

  response.status(200).json(
    publicUserResponseSchema.parse({
      ...user,
      createdAt: user.createdAt.toISOString(),
    }),
  );
};
