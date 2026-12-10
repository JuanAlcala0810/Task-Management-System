import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { errorHandler } from "../../middleware/error-handler.js";
import { createAuthRouter } from "./auth.routes.js";
import {
  authCookiePath,
  csrfCookieName,
  getCsrfCookieOptions,
  getRefreshCookieOptions,
  refreshCookieName,
} from "./cookies.js";

function createTestApp() {
  const app = express();
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(cookieParser());
  app.use(express.json());
  app.use("/api/v1/auth", createAuthRouter());
  app.use(errorHandler);
  return app;
}

function getSetCookies(response: request.Response): string[] {
  const cookies = response.headers["set-cookie"];
  return typeof cookies === "string" ? [cookies] : (cookies ?? []);
}

describe("authentication HTTP security controls", () => {
  it("issues a no-store CSRF token and limits CORS to the configured credentialed origin", async () => {
    const response = await request(createTestApp())
      .get("/api/v1/auth/csrf")
      .set("Origin", env.WEB_ORIGIN);

    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["access-control-allow-origin"]).toBe(env.WEB_ORIGIN);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${csrfCookieName}=`),
        expect.stringContaining(`Path=${authCookiePath}`),
      ]),
    );
    expect(response.body.csrfToken).toBeTruthy();
  });

  it("requires a trusted Origin and a valid CSRF cookie/header pair", async () => {
    const app = createTestApp();
    const csrf = await request(app)
      .get("/api/v1/auth/csrf")
      .set("Origin", env.WEB_ORIGIN);
    const csrfToken = csrf.body.csrfToken as string;
    const csrfCookie = getSetCookies(csrf)
      .find((cookie: string) => cookie.startsWith(`${csrfCookieName}=`))
      ?.split(";")[0];

    const missingHeader = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", env.WEB_ORIGIN)
      .set("Cookie", csrfCookie ?? "");
    const untrustedOrigin = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", "https://attacker.example")
      .set("Cookie", csrfCookie ?? "")
      .set("X-CSRF-Token", csrfToken);
    const missingOrigin = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", csrfCookie ?? "")
      .set("X-CSRF-Token", csrfToken);
    const mismatchedToken = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", env.WEB_ORIGIN)
      .set("Cookie", csrfCookie ?? "")
      .set("X-CSRF-Token", `${csrfToken}forged`);

    expect(missingHeader.status).toBe(403);
    expect(untrustedOrigin.status).toBe(403);
    expect(missingOrigin.status).toBe(403);
    expect(mismatchedToken.status).toBe(403);
  });

  it("uses secure production cookie attributes and matching path", async () => {
    const options = getRefreshCookieOptions("production");
    const csrfOptions = getCsrfCookieOptions("production");

    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: authCookiePath,
    });
    expect(csrfOptions).toMatchObject({
      httpOnly: false,
      secure: true,
      sameSite: "lax",
      path: authCookiePath,
    });
  });

  it("clears the refresh cookie with matching attributes", async () => {
    const app = createTestApp();
    const csrf = await request(app)
      .get("/api/v1/auth/csrf")
      .set("Origin", env.WEB_ORIGIN);
    const csrfToken = csrf.body.csrfToken as string;
    const csrfCookie = getSetCookies(csrf)
      .find((cookie: string) => cookie.startsWith(`${csrfCookieName}=`))
      ?.split(";")[0];
    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Origin", env.WEB_ORIGIN)
      .set("Cookie", csrfCookie ?? "")
      .set("X-CSRF-Token", csrfToken);

    expect(logout.status).toBe(204);
    expect(getSetCookies(logout)).toEqual(
      expect.arrayContaining([
        expect.stringContaining(`${refreshCookieName}=;`),
        expect.stringContaining(`${csrfCookieName}=;`),
        expect.stringContaining(`Path=${authCookiePath}`),
        expect.stringContaining("HttpOnly"),
        expect.stringContaining("SameSite=Lax"),
      ]),
    );
  });

  it("rate-limits authentication attempts", async () => {
    const app = createTestApp();
    let response: request.Response | undefined;

    for (let attempt = 0; attempt <= env.AUTH_RATE_LIMIT_MAX; attempt += 1) {
      response = await request(app).post("/api/v1/auth/login").send({});
    }

    expect(response?.status).toBe(429);
    expect(response?.body).toEqual({
      error: {
        code: "RATE_LIMITED",
        message: "Too many authentication attempts. Try again later.",
      },
    });
  });
});
