import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import { csrfCookieName, csrfHeaderName, refreshCookieName } from "./cookies.js";
import { assertCsrfRequest } from "./csrf.js";
import {
  createCsrfToken,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshSession,
  registerUser,
} from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";

const preventCaching: RequestHandler = (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Pragma", "no-cache");
  next();
};

const requireCsrf: RequestHandler = (request, _response, next) => {
  try {
    const cookieToken = request.cookies?.[csrfCookieName] as string | undefined;
    assertCsrfRequest(
      request.get("origin"),
      cookieToken,
      request.get(csrfHeaderName),
      request.cookies?.[refreshCookieName] as string | undefined,
    );
    next();
  } catch (error) {
    next(error);
  }
};

export function createAuthRouter(): Router {
  const router = Router();
  const authenticationRateLimit = rateLimit({
    windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
    limit: env.AUTH_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: "Too many authentication attempts. Try again later.",
        },
      });
    },
  });

  router.use(preventCaching);
  router.get("/csrf", createCsrfToken);
  router.post("/register", authenticationRateLimit, requireCsrf, registerUser);
  router.post("/login", authenticationRateLimit, requireCsrf, loginUser);
  router.post("/refresh", requireCsrf, refreshSession);
  router.post("/logout", requireCsrf, logoutUser);
  router.get("/me", requireAuth, getCurrentUser);

  return router;
}
