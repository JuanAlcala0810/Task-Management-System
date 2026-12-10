import type { ErrorRequestHandler } from "express";

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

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

  if (error instanceof ApiError) {
    response.status(error.statusCode).json({
      error: { code: error.code, message: error.message },
    });
    return;
  }

  const clientErrorStatus = getClientErrorStatus(error);
  const statusCode = clientErrorStatus ?? 500;

  if (statusCode >= 500) {
    console.error("Unhandled API error.");
  }

  const message =
    statusCode >= 500
      ? "Internal server error"
      : statusCode === 413
        ? "Request body is too large."
        : "Request could not be processed.";

  response.status(statusCode).json({ error: { message } });
};
