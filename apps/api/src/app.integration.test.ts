import { databaseReadinessResponseSchema } from "@task-management/contracts";
import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { app } from "./app.js";
import { prisma } from "./database/prisma.js";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("GET /api/v1/health/ready with PostgreSQL", () => {
  it("executes a real database query against the isolated test database", async () => {
    const response = await request(app).get("/api/v1/health/ready");

    expect(response.status).toBe(200);
    expect(databaseReadinessResponseSchema.parse(response.body)).toEqual({
      status: "ready",
      database: "available",
    });
  });
});
