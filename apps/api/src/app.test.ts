import { healthResponseSchema } from "@task-management/contracts";
import express from "express";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { app, createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./database/prisma.js";
import { errorHandler } from "./middleware/error-handler.js";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/v1/health", () => {
  it("returns a response matching the shared health contract", async () => {
    const response = await request(app).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(healthResponseSchema.parse(response.body)).toEqual({ status: "ok" });
  });
});

describe("unknown API routes", () => {
  it("returns a JSON not-found response", async () => {
    const response = await request(app).get("/api/v1/unknown");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { message: "Not found" } });
  });

  it("only advertises the configured origin for credentialed CORS", async () => {
    const response = await request(app)
      .get("/api/v1/auth/csrf")
      .set("Origin", "https://attacker.example");

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(env.WEB_ORIGIN);
    expect(response.headers["access-control-allow-origin"]).not.toBe(
      "https://attacker.example",
    );
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("uses the configured fixed proxy-hop count", () => {
    expect(app.get("trust proxy")).toBe(env.TRUST_PROXY_HOPS);
  });

  it("limits JSON request bodies and returns a safe 413 response", async () => {
    const oversizedBody = JSON.stringify({ value: "x".repeat(110 * 1024) });
    const response = await request(app)
      .post("/api/v1/auth/register")
      .set("Content-Type", "application/json")
      .send(oversizedBody);

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { message: "Request body is too large." },
    });
    expect(response.text).not.toContain("x".repeat(100));
  });

  it("does not echo malformed JSON or internal error messages", async () => {
    const secretLikeInput = "sensitive-password-fragment";
    const malformedJson = await request(app)
      .post("/api/v1/auth/login")
      .set("Content-Type", "application/json")
      .send(`{"email":"${secretLikeInput}",`);
    const privateError = new Error(
      "postgresql://private-user:private-password@localhost/database",
    );
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const failingApp = express();
    failingApp.get("/failure", () => {
      throw privateError;
    });
    failingApp.use(errorHandler);

    try {
      const internalError = await request(failingApp).get("/failure");

      expect(malformedJson.status).toBe(400);
      expect(malformedJson.text).not.toContain(secretLikeInput);
      expect(malformedJson.body).toEqual({
        error: { message: "Request could not be processed." },
      });
      expect(internalError.status).toBe(500);
      expect(internalError.text).not.toContain("private-password");
      expect(internalError.body).toEqual({
        error: { message: "Internal server error" },
      });
      expect(logError).toHaveBeenCalledWith("Unhandled API error.");
      expect(logError).not.toHaveBeenCalledWith("Unhandled API error:", privateError);
    } finally {
      logError.mockRestore();
    }
  });
});

describe("GET /api/v1/health/ready", () => {
  it("keeps liveness independent of a failed database check", async () => {
    const unavailableApp = createApp(async () => {
      throw new Error("Database is unreachable.");
    });
    const response = await request(unavailableApp).get("/api/v1/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("returns ready when the database connectivity check succeeds", async () => {
    const readyApp = createApp(async () => undefined);
    const response = await request(readyApp).get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ready",
      database: "available",
    });
  });

  it("returns a safe not-ready response when the database check fails", async () => {
    const readinessError = new Error(
      "postgresql://private-user:private-password@localhost/database",
    );
    const logError = vi.spyOn(console, "error").mockImplementation(() => {});
    const unavailableApp = createApp(async () => {
      throw readinessError;
    });

    try {
      const response = await request(unavailableApp).get("/api/v1/health/ready");

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        status: "not_ready",
        database: "unavailable",
      });
      expect(response.text).not.toContain("private-password");
      expect(logError).toHaveBeenCalledWith("Database readiness check failed.");
    } finally {
      logError.mockRestore();
    }
  });
});
