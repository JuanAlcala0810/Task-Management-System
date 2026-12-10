import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./database/prisma.js";

const port = env.PORT ?? env.API_PORT;
const server = app.listen(port, () => {
  console.info(`API listening on port ${port}`);
});

server.on("error", (error: Error) => {
  console.error("API server failed:", error);
  process.exitCode = 1;
});

let isShuttingDown = false;

async function shutDown(signal: NodeJS.Signals) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.info(`${signal} received; closing the API server.`);

  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  } catch (error) {
    console.error("HTTP server shutdown failed:", error);
    process.exitCode = 1;
  }

  try {
    await prisma.$disconnect();
    console.info("API server and database client closed.");
  } catch (error) {
    console.error("Database client shutdown failed:", error);
    process.exitCode = 1;
  }
}

process.once("SIGINT", shutDown);
process.once("SIGTERM", shutDown);
