import { z } from "zod";
import { resolveApiUrl } from "./config.js";

const apiErrorSchema = z.object({
  error: z
    .object({
      code: z.string().optional(),
      message: z.string(),
    })
    .passthrough(),
});

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ApiNetworkError extends Error {
  constructor() {
    super("Unable to reach TaskFlow. Check your connection and try again.");
    this.name = "ApiNetworkError";
  }
}

export class ApiResponseError extends Error {
  constructor() {
    super("The server returned a response that could not be validated.");
    this.name = "ApiResponseError";
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  accessToken?: string;
  credentials?: RequestCredentials;
  headers?: HeadersInit;
  signal?: AbortSignal;
}

export async function requestApi<T>(
  endpoint: string,
  schema: z.ZodType<T>,
  options: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (options.accessToken) {
    headers.set("Authorization", `Bearer ${options.accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(resolveApiUrl(endpoint), {
      method: options.method ?? "GET",
      headers,
      credentials: options.credentials ?? "omit",
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiNetworkError();
  }

  if (!response.ok) {
    const body = await readResponseBody(response);
    const parsedError = apiErrorSchema.safeParse(body);
    throw new ApiError(
      response.status,
      parsedError.success
        ? (parsedError.data.error.code ?? "REQUEST_FAILED")
        : "REQUEST_FAILED",
      parsedError.success
        ? parsedError.data.error.message
        : "The request could not be completed.",
    );
  }

  if (response.status === 204) {
    return parseResponse(schema, undefined);
  }

  return parseResponse(schema, await readResponseBody(response));
}

async function readResponseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiResponseError();
  }
}

function parseResponse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiResponseError();
  }
  return result.data;
}
