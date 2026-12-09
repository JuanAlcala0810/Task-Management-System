import type { ErrorRequestHandler } from "express";

function getClientErrorStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null || !("status" in error)) {
    return undefined;
  }

  const { status } = error;
  return typeof status === "number" && status >= 400 && status < 500 ? status : undefined;
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const clientErrorStatus = getClientErrorStatus(error);
  const statusCode = clientErrorStatus ?? 500;

  if (statusCode >= 500) {
    console.error("Unhandled API error:", error);
  }

  const message =
    statusCode >= 500
      ? "Internal server error"
      : error instanceof Error
        ? error.message
        : "Request failed";

  response.status(statusCode).json({ error: { message } });
};
