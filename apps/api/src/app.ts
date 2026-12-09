import cors from "cors";
import express from "express";
import {
  databaseReadinessResponseSchema,
  type HealthResponse,
} from "@task-management/contracts";
import { checkDatabaseConnection } from "./database/prisma.js";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";

export function createApp(checkDatabase: () => Promise<void> = checkDatabaseConnection) {
  const app = express();

  app.disable("x-powered-by");
  app.use(cors({ origin: env.WEB_ORIGIN }));
  app.use(express.json());

  app.get("/api/v1/health", (_request, response) => {
    const healthResponse: HealthResponse = { status: "ok" };
    response.status(200).json(healthResponse);
  });

  app.get("/api/v1/health/ready", async (_request, response) => {
    try {
      await checkDatabase();
      const readinessResponse = databaseReadinessResponseSchema.parse({
        status: "ready",
        database: "available",
      });
      response.status(200).json(readinessResponse);
    } catch (error) {
      console.error("Database readiness check failed:", error);
      const readinessResponse = databaseReadinessResponseSchema.parse({
        status: "not_ready",
        database: "unavailable",
      });
      response.status(503).json(readinessResponse);
    }
  });

  app.use((_request, response) => {
    response.status(404).json({ error: { message: "Not found" } });
  });

  app.use(errorHandler);

  return app;
}

export const app = createApp();
