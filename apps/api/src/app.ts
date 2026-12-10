import { extname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import {
  databaseReadinessResponseSchema,
  type HealthResponse,
} from "@task-management/contracts";
import { checkDatabaseConnection } from "./database/prisma.js";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/error-handler.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createTaskRouter } from "./modules/tasks/task.routes.js";

export function createApp(checkDatabase: () => Promise<void> = checkDatabaseConnection) {
  const app = express();

  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type", "X-CSRF-Token"],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "100kb" }));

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
    } catch {
      console.error("Database readiness check failed.");
      const readinessResponse = databaseReadinessResponseSchema.parse({
        status: "not_ready",
        database: "unavailable",
      });
      response.status(503).json(readinessResponse);
    }
  });

  app.use("/api/v1/auth", createAuthRouter());
  app.use("/api/v1/tasks", createTaskRouter());

  app.use("/api", (_request, response) => {
    response.status(404).json({ error: { message: "Not found" } });
  });

  if (env.NODE_ENV === "production") {
    const webDistPath = fileURLToPath(new URL("../../web/dist/", import.meta.url));
    app.use(
      express.static(webDistPath, {
        index: false,
        setHeaders(response, assetPath) {
          const webAssetPath = relative(webDistPath, assetPath);
          response.setHeader(
            "Cache-Control",
            webAssetPath.startsWith(`assets${sep}`)
              ? "public, max-age=31536000, immutable"
              : "no-cache",
          );
        },
      }),
    );

    app.get(/.*/, (request, response, next) => {
      if (request.path.startsWith("/assets/") || extname(request.path) !== "") {
        next();
        return;
      }

      response.setHeader("Cache-Control", "no-cache");
      response.sendFile(
        fileURLToPath(new URL("../../web/dist/index.html", import.meta.url)),
        { cacheControl: false },
        (error) => {
          if (error) {
            next(error);
          }
        },
      );
    });
  }

  app.use((_request, response) => {
    response.status(404).json({ error: { message: "Not found" } });
  });

  app.use(errorHandler);

  return app;
}

export const app = createApp();
