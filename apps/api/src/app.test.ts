import { healthResponseSchema } from "@task-management/contracts";
import request from "supertest";
import { afterAll, describe, expect, it, vi } from "vitest";
import { app, createApp } from "./app.js";
import { prisma } from "./database/prisma.js";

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
      expect(logError).toHaveBeenCalledWith(
        "Database readiness check failed:",
        readinessError,
      );
    } finally {
      logError.mockRestore();
    }
  });
});
